// Lo escrito en un diálogo no se pierde sin preguntar, y cerrar sesión pregunta.
//
// Los formularios guardan sus valores solo en los campos: cerrar el diálogo los
// borra. El velo, Escape, la ✕ y «Cancelar» cierran si no hay nada escrito y
// preguntan si lo hay (decisión de noviembre de 2026: antes el velo no cerraba un
// formulario ni con nada escrito). El importador de Excel sigue la misma regla
// con un archivo cargado. El historial se abre dentro del formulario, sin
// desmontarlo.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const leer = (ruta: string) => readFile(new URL(`../${ruta}`, import.meta.url), "utf8");

test("los formularios preguntan antes de descartar lo escrito", async () => {
  const [estado, capa] = await Promise.all([
    leer("app/estado/use-dialogos.ts"),
    leer("components/modal-layer.tsx"),
  ]);
  assert.match(estado, /DIALOGOS_DE_FORMULARIO: readonly ModalName\[\] = \[\s*"trip",\s*"person",\s*"generate",\s*"close",\s*"reserve",\s*\]/);
  assert.match(estado, /if \(event\.key === "Escape"\) pedirCierre\(\);/);
  assert.match(estado, /if \(modificadoRef\.current\) \{\s*setConfirmandoDescarte\(true\);/);
  // El velo hace lo mismo que Escape y la ✕: pasa por pedirCierre, que cierra
  // sin cambios y pregunta con cambios. Ya no hay excepción por tipo de diálogo.
  // `preventDefault` deja el foco donde lo puso la pregunta («Seguir editando»):
  // sin él, el navegador lo manda al cuerpo al terminar el toque.
  assert.match(capa, /onMouseDown=\{\(event\) => \{[\s\S]{0,400}if \(event\.target !== event\.currentTarget\) return;\s*event\.preventDefault\(\);\s*pedirCierre\(\);\s*\}\}/);
  assert.doesNotMatch(capa, /DIALOGOS_DE_FORMULARIO/);
  assert.doesNotMatch(capa, /onMouseDown[\s\S]{0,240}closeModal\(\)/, "el velo no cierra sin preguntar");
  assert.match(capa, /onChange=\{marcarModificado\}/);
  assert.match(capa, /aria-label="Cerrar"[\s\S]{0,80}onClick=\{pedirCierre\}/);
  assert.match(capa, /cancelLabel="Seguir editando"\s*confirmLabel="Descartar cambios"/);
  // Los códigos de Mis vuelos se ven una sola vez: cerrar con alguno sin enviar
  // pregunta con su propio texto.
  assert.match(capa, /cancelLabel="Seguir enviando"\s*confirmLabel="Cerrar igual"/);
  for (const dialogo of ["trip", "person", "generate", "close", "reserve"]) {
    const fuente = await leer(`components/${dialogo}-dialog.tsx`);
    assert.match(fuente, /onCancel=\{pedirCierre\}/, `${dialogo}: «Cancelar» pregunta`);
    assert.doesNotMatch(fuente, /closeModal/, `${dialogo}: no cierra sin preguntar`);
  }
});

test("el importador de Excel pregunta con un archivo cargado", async () => {
  const [estado, capa, panel] = await Promise.all([
    leer("app/estado/use-dialogos.ts"),
    leer("components/modal-layer.tsx"),
    leer("app/excel-sync-panel.tsx"),
  ]);
  assert.match(estado, /function fijarModificado\(conCambios: boolean\) \{\s*modificadoRef\.current = conCambios;\s*\}/);
  // «Cancelar» y «Volver a Personas» del importador pasan por pedirCierre.
  assert.match(capa, /<ExcelSyncPanel[\s\S]{0,200}onClose=\{pedirCierre\}\s*onCambiosChange=\{fijarModificado\}/);
  // Hay cambios desde que se elige un archivo hasta que se aplican o se vuelve a empezar.
  assert.match(panel, /onCambiosChange\?\.\(phase !== "idle" && phase !== "done"\);/);
});

test("el historial se abre dentro del formulario", async () => {
  for (const [dialogo, titulo] of [["trip", "Historial del viaje"], ["person", "Historial de la persona"]]) {
    const fuente = await leer(`components/${dialogo}-dialog.tsx`);
    assert.match(fuente, new RegExp(`<HistorialEnFicha titulo="${titulo}" />`));
    assert.doesNotMatch(fuente, /showHistory|showPersonHistory/, `${dialogo}: no cambia de diálogo`);
  }
  const acciones = await leer("app/estado/use-acciones-viajes.ts");
  const cargar = acciones.slice(acciones.indexOf("async function cargarHistorial"));
  assert.doesNotMatch(cargar.slice(0, cargar.indexOf("\n  }\n")), /abrirModal/, "cargar no abre otro diálogo");
});

test("el historial dentro del formulario no borra el error del formulario y, si no carga, ofrece Reintentar", async () => {
  const acciones = await leer("app/estado/use-acciones-viajes.ts");
  const cargar = acciones.slice(acciones.indexOf("async function cargarHistorial"));
  const cuerpo = cargar.slice(0, cargar.indexOf("\n  }\n"));
  // Desde la ficha no se limpia el error que ya muestra el formulario, ni el
  // fallo del historial va arriba del formulario: lo dice la sección.
  assert.match(cuerpo, /if \(!enFicha\) clearMessages\(\);/);
  assert.match(cuerpo, /if \(!enFicha\) setFormError\(/);
  assert.match(acciones, /verHistorialEnFicha\(\): Promise<boolean> \{\s*if \(editTrip\) return cargarHistorial\(\[editTrip\.id\], true\);/);
  const historial = await leer("components/history-dialog.tsx");
  const enFicha = historial.slice(historial.indexOf("export function HistorialEnFicha"));
  assert.match(enFicha, /if \(!\(await verHistorialEnFicha\(\)\)\) setEstado\("fallo"\);/);
  assert.match(enFicha, /role="alert"[\s\S]*No se pudo cargar el historial\. Intenta de nuevo\.[\s\S]*Reintentar/);
});

test("la confirmación es la de la familia: foco en la salida segura y botón rojo", async () => {
  const caja = await leer("components/ui/confirm-dialog.tsx");
  assert.match(caja, /role="alertdialog"/);
  assert.match(caja, /cancelar\.current\?\.focus\(\)/);
  assert.match(caja, /variant="danger" onClick=\{onConfirm\}/);
  assert.match(caja, /window\.addEventListener\("keydown", teclas, true\)/);
  // El foco de antes se lee al montar: en el efecto el diálogo de atrás ya es
  // `inert` y el foco estaría en el cuerpo.
  assert.match(caja, /const \[anterior\] = useState\(\(\) =>\s*document\.activeElement instanceof HTMLElement/);
  assert.doesNotMatch(caja, /useEffect\(\(\) => \{\s*const anterior/);
  // Tocar fuera de la pregunta cancela sin dejar el foco en el cuerpo.
  assert.match(caja, /if \(event\.target !== event\.currentTarget\) return;\s*event\.preventDefault\(\);\s*onCancel\(\);/);
});

test("salir vive en Configuración y pregunta; en la demostración avisa que se pierden los cambios", async () => {
  const [nav, config, sesion] = await Promise.all([
    leer("components/side-nav.tsx"),
    leer("components/configuracion-view.tsx"),
    leer("app/estado/use-acciones-sesion.ts"),
  ]);
  // El riel ya no sale ni elige el tema con un desplegable: solo dice quién está
  // y recorre el tema con un botón, como Parte Diario.
  assert.doesNotMatch(nav, /Cerrar sesión|Salir de la demostración|<select/);
  assert.match(nav, /className="db-rail-icon-button"\s*aria-label=\{`Tema: \$\{etiquetaDeTema\(preferenciaTema\)\}`\}/);
  assert.match(nav, /<IconoTema key=\{preferenciaTema\}/);
  // Configuración pregunta antes de salir, con la confirmación común.
  assert.match(config, /onClick=\{\(\) => setConfirmandoSalida\(true\)\}/);
  assert.match(config, /Se pierden los cambios que hiciste en la demostración/);
  assert.match(config, /Vas a salir de Daybook Travel en este dispositivo/);
  assert.match(config, /<ConfirmDialog[\s\S]*onConfirm=\{\(\) => \{\s*setConfirmandoSalida\(false\);\s*void salir\(\);/);
  // La salida de verdad: en la demostración no hay sesión que cerrar, y se
  // vuelve a la Agenda para no entrar de nuevo en Configuración.
  assert.match(sesion, /async function salir\(\) \{[\s\S]*if \(!demo\) await db\(\)\.auth\.signOut\(\);[\s\S]*setView\("Agenda"\);/);
});
