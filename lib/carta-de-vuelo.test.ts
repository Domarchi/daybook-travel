import test from "node:test";
import assert from "node:assert/strict";
import { puntoPorLargo, trazoDelArco } from "./avion-en-ruta.ts";
import {
  AEROPUERTOS_DE_LA_CARTA,
  arcoDelVuelo,
  EN_EL_AIRE_MS,
  EN_TIERRA_MS,
  marcasDeLaRosa,
  meridianos,
  momentoDelPlan,
  paralelos,
  pixelesDeKm,
  PLAN_DE_LA_CARTA,
  POSE_QUIETA,
  pulsoEn,
  RUTAS_DE_LA_CARTA,
  yDeLatitud,
} from "./carta-de-vuelo.ts";

const CICLO = EN_EL_AIRE_MS + EN_TIERRA_MS;

test("yDeLatitud: 62 px por grado, con 22° S en y = 80", () => {
  assert.equal(yDeLatitud(22), 80);
  assert.equal(yDeLatitud(24), 204);
  assert.equal(yDeLatitud(34), 824);
  assert.equal(yDeLatitud(27.5), 421);
});

test("los aeropuertos quedan cerca de su latitud en la escala de la carta", () => {
  // La carta es un esquema, no un mapa exacto: se admite medio grado.
  const latitudes: Record<string, number> = { CPO: 27.26, SCL: 33.39, ANF: 23.44, CJC: 22.5 };
  for (const [codigo, latitud] of Object.entries(latitudes)) {
    const y = AEROPUERTOS_DE_LA_CARTA[codigo].y;
    assert.ok(Math.abs(y - yDeLatitud(latitud)) <= 31, `${codigo}: y ${y} lejos de ${latitud}° S`);
  }
});

test("paralelos cada 2°, de 24° S a 34° S, con su y", () => {
  assert.deepEqual(
    paralelos().map(({ grados }) => grados),
    [24, 26, 28, 30, 32, 34],
  );
  for (const { grados, y } of paralelos()) assert.equal(y, yDeLatitud(grados));
});

test("meridianos cada 160 px desde x = 80, dentro de la carta", () => {
  assert.deepEqual(meridianos(), [80, 240, 400, 560, 720, 880, 1040, 1200, 1360]);
  assert.deepEqual(meridianos(400), [80, 240]);
});

test("la escala gráfica usa la misma escala de latitud", () => {
  // 111,2 km son un grado: 62 px.
  assert.equal(pixelesDeKm(111.2), 62);
  assert.ok(Math.abs(pixelesDeKm(100) - 55.76) < 0.01);
  assert.equal(pixelesDeKm(200), 2 * pixelesDeKm(100));
});

test("la rosa tiene una marca cada 15°, más largas en los puntos cardinales", () => {
  const marcas = marcasDeLaRosa();
  assert.equal(marcas.length, 24);
  assert.deepEqual(
    marcas.filter(({ interior }) => interior === 50).map(({ angulo }) => angulo),
    [0, 90, 180, 270],
  );
  assert.deepEqual(
    marcas.filter(({ interior }) => interior === 56).map(({ angulo }) => angulo),
    [45, 135, 225, 315],
  );
  assert.ok(marcas.every(({ interior }) => interior < 64));
});

test("el plan vuela cada ruta una vez de ida y otra de vuelta", () => {
  assert.equal(PLAN_DE_LA_CARTA.length, 2 * RUTAS_DE_LA_CARTA.length);
  const vistos = new Set(PLAN_DE_LA_CARTA.map(({ origen, destino }) => `${origen}-${destino}`));
  assert.equal(vistos.size, PLAN_DE_LA_CARTA.length, "sin vuelos repetidos");
  for (const { origen, destino } of PLAN_DE_LA_CARTA) {
    assert.ok(vistos.has(`${destino}-${origen}`), `falta la vuelta de ${origen} → ${destino}`);
  }
  assert.deepEqual(PLAN_DE_LA_CARTA[0], { origen: "CPO", destino: "ANF" }, "empieza saliendo de la obra");
});

test("arcoDelVuelo sale del aeropuerto de origen y llega al de destino", () => {
  for (const vuelo of PLAN_DE_LA_CARTA) {
    const arco = arcoDelVuelo(vuelo);
    assert.ok(arco, `${vuelo.origen} → ${vuelo.destino} no tiene ruta`);
    assert.deepEqual(arco.desde, AEROPUERTOS_DE_LA_CARTA[vuelo.origen]);
    assert.deepEqual(arco.hasta, AEROPUERTOS_DE_LA_CARTA[vuelo.destino]);
  }
  // La vuelta pasa por la misma curva.
  const ida = arcoDelVuelo({ origen: "SCL", destino: "CPO" })!;
  const vuelta = arcoDelVuelo({ origen: "CPO", destino: "SCL" })!;
  assert.deepEqual(ida.control, vuelta.control);
  assert.equal(trazoDelArco(ida), "M1170 760 Q1250 590 1090 430");
});

test("arcoDelVuelo no inventa rutas", () => {
  assert.equal(arcoDelVuelo({ origen: "ANF", destino: "SCL" }), null);
  assert.equal(arcoDelVuelo({ origen: "CPO", destino: "LSC" }), null);
});

test("momentoDelPlan: 9 s en el aire con la curva de vuelo", () => {
  assert.deepEqual(momentoDelPlan(0, 8), { vuelo: 0, avance: 0, estela: 0.9, avion: 1 });
  const mitad = momentoDelPlan(EN_EL_AIRE_MS / 2, 8);
  assert.equal(mitad.vuelo, 0);
  assert.equal(mitad.avance, 0.5);
  // Despega y aterriza lento.
  assert.ok(momentoDelPlan(EN_EL_AIRE_MS * 0.1, 8).avance < 0.1);
  assert.ok(momentoDelPlan(EN_EL_AIRE_MS * 0.9, 8).avance > 0.9);
  let anterior = -1;
  for (let ms = 0; ms < EN_EL_AIRE_MS; ms += 250) {
    const { avance } = momentoDelPlan(ms, 8);
    assert.ok(avance >= anterior, "no retrocede");
    anterior = avance;
  }
});

test("momentoDelPlan: 2 s en tierra, en el destino, mientras se apagan el avión y la estela", () => {
  const aterriza = momentoDelPlan(EN_EL_AIRE_MS, 8);
  assert.deepEqual(aterriza, { vuelo: 0, avance: 1, estela: 0.9, avion: 1 });
  const enTierra = momentoDelPlan(EN_EL_AIRE_MS + EN_TIERRA_MS / 2, 8);
  assert.equal(enTierra.avance, 1);
  assert.ok(Math.abs(enTierra.estela - 0.45) < 1e-9);
  assert.ok(enTierra.avion < enTierra.estela / 0.9, "el avión se apaga antes que la estela");
  const casiSale = momentoDelPlan(CICLO - 1, 8);
  assert.equal(casiSale.avion, 0);
  assert.ok(casiSale.estela < 0.01);
});

test("momentoDelPlan pasa al vuelo siguiente cada 11 s y vuelve a empezar", () => {
  assert.equal(momentoDelPlan(CICLO, 8).vuelo, 1);
  assert.equal(momentoDelPlan(CICLO, 8).avance, 0);
  assert.equal(momentoDelPlan(7 * CICLO + 1, 8).vuelo, 7);
  assert.equal(momentoDelPlan(8 * CICLO, 8).vuelo, 0);
  assert.equal(momentoDelPlan(3 * CICLO, 2).vuelo, 1, "el arco del teléfono: ida y vuelta");
  assert.equal(momentoDelPlan(-500, 8).vuelo, 0, "un tiempo negativo es el comienzo");
  assert.equal(momentoDelPlan(-500, 8).avance, 0);
});

test("la pose quieta es el 90 % del primer vuelo, con la estela", () => {
  assert.deepEqual(POSE_QUIETA, { vuelo: 0, avance: 0.9, estela: 0.9, avion: 1 });
  // Fuera de Copiapó, camino de Antofagasta, sin llegar todavía.
  const arco = arcoDelVuelo(PLAN_DE_LA_CARTA[0])!;
  const punto = puntoPorLargo(arco, POSE_QUIETA.avance);
  const destino = AEROPUERTOS_DE_LA_CARTA.ANF;
  const distancia = Math.hypot(punto.x - destino.x, punto.y - destino.y);
  assert.ok(distancia > 15 && distancia < 40, `a ${distancia.toFixed(1)} px de ANF`);
});

test("pulsoEn: el anillo crece y se apaga cada 4 s", () => {
  assert.deepEqual(pulsoEn(0), { escala: 0.4, opacidad: 0.55 });
  const medio = pulsoEn(1400);
  assert.ok(medio.escala > 0.4 && medio.escala < 2.6);
  assert.ok(medio.opacidad > 0 && medio.opacidad < 0.55);
  assert.deepEqual(pulsoEn(2800), { escala: 2.6, opacidad: 0 });
  assert.deepEqual(pulsoEn(3999), { escala: 2.6, opacidad: 0 });
  assert.deepEqual(pulsoEn(4000), pulsoEn(0), "se repite");
  assert.deepEqual(pulsoEn(9400), pulsoEn(1400));
  let anterior = 0;
  for (let ms = 0; ms < 2800; ms += 100) {
    const { escala } = pulsoEn(ms);
    assert.ok(escala >= anterior, "solo crece");
    anterior = escala;
  }
});

test("el fondo de la entrada es decorativo y no trae colores propios", async () => {
  const { readFile } = await import("node:fs/promises");
  const raiz = new URL("../", import.meta.url);
  for (const archivo of [
    "components/avion/mapa-de-rutas.tsx",
    "components/avion/arco-de-la-entrada.tsx",
    "components/avion/rosa-de-los-vientos.tsx",
  ]) {
    const fuente = await readFile(new URL(archivo, raiz), "utf8");
    assert.doesNotMatch(fuente, /#[0-9a-f]{3,8}\b|rgba?\(/i, `${archivo}: los colores salen de @daybook/design`);
    if (archivo.endsWith("rosa-de-los-vientos.tsx")) continue;
    assert.match(fuente, /aria-hidden="true"/, `${archivo}: aria-hidden`);
    assert.match(fuente, /focusable="false"/, `${archivo}: focusable`);
    assert.match(fuente, /pointer-events-none/, `${archivo}: sin eventos de puntero`);
    assert.match(fuente, /useBucleDelAvion\(/, `${archivo}: el reloj común`);
  }
  const vista = await readFile(new URL("components/login-view.tsx", raiz), "utf8");
  assert.match(vista, /<MapaDeRutas \/>/);
  assert.match(vista, /<header[^>]*>\s*<ArcoDeLaEntrada \/>/, "el arco del teléfono va dentro de la cabecera");
});
