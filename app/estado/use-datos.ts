// Los datos que vienen de la base (personas, viajes, documentos, ventana de compra),
// el acceso del usuario y la recarga: al entrar, cada minuto y a pedido.
//
// El texto de las funciones es el mismo que tenían dentro de `store.tsx`; solo
// cambió dónde viven. Lo que usan de los otros hooks lo reciben en `e`.

import { useEffect, useRef, useState } from "react";
import { DocumentoDePersona, TipoDeDocumento } from "../../lib/accreditation";
import { VENTANA_POR_OMISION } from "../../lib/purchase";
import { db } from "../../lib/supabase";
import { AccessStatus, Person, Trip } from "../../lib/types";
import type { Avisos } from "./use-avisos";
import type { Sesion } from "./use-sesion";
import { avisoDeError } from "@/lib/avisos";
import { esSinConexion, mensajeDeCarga } from "@/lib/errores";
import { MS_DE_LA_CASCADA } from "@/components/ui/cascada";
import { leerNovedad, type Confirmacion, type Novedad } from "@/lib/bandeja";
import { avisarDespacho, habilitarDespacho } from "@/lib/whatsapp-despacho-cliente";

type Entrada = Avisos & Sesion;

export function useDatos(e: Entrada) {
  const {
    demo,
    email,
    setNotice,
  } = e;

  const [accessStatus, setAccessStatus] = useState<AccessStatus>("checking");
  const [isAdmin, setIsAdmin] = useState(false);
  const [people, setPeople] = useState<Person[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [documentTypes, setDocumentTypes] = useState<TipoDeDocumento[]>([]);
  const [documents, setDocuments] = useState<DocumentoDePersona[]>([]);
  // El bot de WhatsApp (migración 017): lo que avisaron los trabajadores y sus
  // confirmaciones. Sin la 017 aplicada, `whatsappDisponible` queda en false y
  // la pantalla no muestra nada de esto.
  const [bandeja, setBandeja] = useState<Novedad[]>([]);
  const [confirmaciones, setConfirmaciones] = useState<Confirmacion[]>([]);
  const [whatsappDisponible, setWhatsappDisponible] = useState(false);

  const [loading, setLoading] = useState(false);
  // Si la última carga fallida fue por falta de señal o porque el servidor
  // respondió con error: la pantalla de error dice cosas distintas.
  const [cargaSinConexion, setCargaSinConexion] = useState(false);

  // La primera carga: las filas de Viajes y Personas que reemplazan al
  // esqueleto entran en cascada (`.db-row-in` de @daybook/design 0.11). Dura lo
  // que la cascada más larga (ocho filas: 7 × 30 + 180 ms) y un margen; una
  // recarga, un filtro o cambiar de vista no la vuelven a encender.
  const [filasEnCascada, setFilasEnCascada] = useState(false);
  const primeraCargaHecha = useRef(false);
  useEffect(() => {
    if (!filasEnCascada) return;
    const reloj = setTimeout(() => setFilasEnCascada(false), MS_DE_LA_CASCADA);
    return () => clearTimeout(reloj);
  }, [filasEnCascada]);

  // Dias de anticipacion con que se compran los pasajes. Es una politica de la
  // obra: vive en la base, no en el navegador. Mientras carga vale la de siempre.
  const [purchaseWindow, setPurchaseWindow] = useState(VENTANA_POR_OMISION);

  async function allRows(table: string) {
    const rows: Record<string, unknown>[] = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await db()
        .from(table)
        .select("*")
        .order("id")
        .range(offset, offset + 999);
      if (error) throw error;
      rows.push(...(data ?? []));
      if (!data || data.length < 1000) return rows;
    }
  }

  /**
   * Recargar después de guardar: además de traer los datos, avisa al servidor
   * que revise la cola de avisos de WhatsApp (lib/whatsapp-despacho-cliente.ts).
   * La carga inicial y la de cada minuto no avisan: no guardaron nada.
   */
  async function reload() {
    avisarDespacho();
    await cargar();
  }

  async function cargar() {
    setLoading(true);
    setAccessStatus((current) =>
      current === "allowed" ? current : "checking",
    );
    try {
      const { data: member, error } = await db().rpc("is_member");
      if (error) throw error;
      if (!member) {
        setAccessStatus("denied");
        setPeople([]);
        setTrips([]);
        setDocumentTypes([]);
        setDocuments([]);
        return;
      }
      // Todo lo que sigue es independiente entre sí, así que se pide junto.
      // Antes iba en cadena (personas y viajes, ajustes, tipos de documento,
      // documentos, rol): cada consulta tarda unos 200 ms, y en producción eran
      // más de un segundo solo esperando. Lo opcional sigue siendo opcional:
      // si los ajustes, la acreditación o el rol fallan, la aplicación carga igual.
      const acreditacion = (async () => {
        // Si las tablas todavía no existen (la migración 010 sin aplicar)
        // nada se exige y la aplicación sigue como antes.
        try {
          const [tipos, filas] = await Promise.all([
            db().from("document_types").select("id,name,active").order("name"),
            allRows("person_documents"),
          ]);
          if (tipos.error) throw tipos.error;
          return { tipos: (tipos.data ?? []) as TipoDeDocumento[], filas };
        } catch {
          return null;
        }
      })();
      const whatsapp = (async () => {
        // Si las tablas todavía no existen (la migración 017 sin aplicar), no hay bandeja.
        try {
          const [novedades, confirmadas] = await Promise.all([
            db().from("worker_reports").select("*").order("created_at", { ascending: false }).limit(300),
            db()
              .from("trip_confirmations")
              .select("trip_id,created_at,snapshot")
              .order("created_at", { ascending: false })
              .limit(2000),
          ]);
          if (novedades.error || confirmadas.error) return null;
          return {
            novedades: (novedades.data ?? []).map((fila) => leerNovedad(fila as Record<string, unknown>)),
            confirmaciones: (confirmadas.data ?? []) as Confirmacion[],
          };
        } catch {
          return null;
        }
      })();
      const [peopleRows, tripRows, ajustes, documentos, admin, delBot] = await Promise.all([
        allRows("people"),
        allRows("trips"),
        // Si la tabla todavia no existe, se sigue con la ventana por omision en
        // vez de dejar la aplicacion sin cargar.
        db().from("settings").select("purchase_window_days").maybeSingle(),
        acreditacion,
        // El rol decide si aparece "Accesos". Si la función todavía no existe en
        // la base (la migración 009 sin aplicar) simplemente no se es administrador.
        db().rpc("is_admin"),
        whatsapp,
      ]);
      setPeople(
        (peopleRows as unknown as Person[]).sort((a, b) =>
          a.name.localeCompare(b.name, "es"),
        ),
      );
      setTrips(
        (tripRows as unknown as Trip[]).sort((a, b) =>
          a.date.localeCompare(b.date),
        ),
      );
      if (!ajustes.error && ajustes.data) {
        setPurchaseWindow(
          Number(ajustes.data.purchase_window_days) || VENTANA_POR_OMISION,
        );
      }
      setDocumentTypes(documentos?.tipos ?? []);
      setDocuments((documentos?.filas ?? []) as unknown as DocumentoDePersona[]);
      setIsAdmin(!admin.error && admin.data === true);
      setBandeja(delBot?.novedades ?? []);
      setConfirmaciones(delBot?.confirmaciones ?? []);
      setWhatsappDisponible(Boolean(delBot));
      habilitarDespacho(Boolean(delBot));
      if (!primeraCargaHecha.current) {
        primeraCargaHecha.current = true;
        setFilasEnCascada(true);
      }
      setAccessStatus("allowed");
    } catch (error) {
      setCargaSinConexion(esSinConexion(error));
      setAccessStatus((current) => (current === "allowed" ? current : "error"));
      setNotice(avisoDeError(mensajeDeCarga(error)));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (email && !demo) void cargar();
  }, [email, demo]);

  // Cada minuto, solo con la pestaña a la vista: en segundo plano no hay quién
  // mire y se ahorran consultas. Si se saltó alguna, se recarga una vez al
  // volver a la pestaña.
  useEffect(() => {
    if (!email || demo) return;
    let pendiente = false;
    const timer = setInterval(() => {
      if (document.hidden) pendiente = true;
      else void cargar();
    }, 60_000);
    const alVolver = () => {
      if (document.hidden || !pendiente) return;
      pendiente = false;
      void cargar();
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [email, demo]);

  // Al cerrar sesión, o si se pierde el rol (se recalcula cada minuto junto con
  // los datos), "Accesos" deja de existir y no se puede quedar la pantalla abierta.
  useEffect(() => {
    if (!email || demo) setIsAdmin(false);
    if (!email && !demo) {
      setBandeja([]);
      setConfirmaciones([]);
      setWhatsappDisponible(false);
      habilitarDespacho(false);
    }
  }, [email, demo]);

  return {
    cargaSinConexion,
    accessStatus,
    setAccessStatus,
    isAdmin,
    setIsAdmin,
    people,
    setPeople,
    trips,
    setTrips,
    documentTypes,
    setDocumentTypes,
    documents,
    setDocuments,
    loading,
    setLoading,
    purchaseWindow,
    setPurchaseWindow,
    allRows,
    reload,
    bandeja,
    setBandeja,
    confirmaciones,
    setConfirmaciones,
    whatsappDisponible,
    setWhatsappDisponible,
    filasEnCascada,
  };
}

export type Datos = ReturnType<typeof useDatos>;
