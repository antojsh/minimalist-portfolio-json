import { rentaFor, UVT_2026, WAGE_2026 } from "@/lib/ley-rescate";
import { formatCOP } from "@/lib/uvt";

export const IMPACTO_RESCATE_PATH = "/calculadora-ley-de-rescate";
export const IMPACTO_RESCATE_REVIEW = "2026-12-04";
export const PONENCIA = "https://www.camara.gov.co/wp-content/uploads/2026/12/proyectos-ley/publicaciones/proyecto-36548/INFORME-DE-PONENCIA-02_12_2026-VF.pdf";
export const CAMARA = "https://www.camara.gov.co/ley-rescate-economico/";
export const SENADO = "https://www.senado.gov.co/index.php/el-senado/noticias/7805-con-votaciones-en-bloque-se-acelera-el-tramite-del-rescate-economico";
export const UVT_2027_PROPUESTA = {
    valor: 55_673,
    fuente: "https://www.dian.gov.co/Prensa/Paginas/NN-Proyecto-de-Resolucion-25-11-2026.aspx",
};
export const UMBRAL_SOBRETASA_UVT = 38_000;
export const UMBRAL_PATRIMONIO_UVT = 72_000;
export const MINIMO = WAGE_2026.salary;
export const TOPE_PATRIMONIO = UMBRAL_PATRIMONIO_UVT * UVT_2026;
export const TOPE_DECLARAR_VIGENTE = 1_400 * UVT_2026;
export const TOPE_DECLARAR_PONENCIA = 1_040 * UVT_2026;
export const TOPE_CELULAR = 22 * UVT_2026;
export const TOPE_COMPUTADOR = 50 * UVT_2026;

export type Perfil = "empleado" | "independiente";

export function readRescatePesos(input: string, minimo = 0, maximo = 99_999_999_999_999) {
    const text = input.trim().replace(/^−/, "-");
    if (!/^-?\$?\s*(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(text)) return null;
    const value = Number(text.replace(/[^\d-]/g, ""));
    return value >= minimo && value <= maximo ? value : null;
}

// Ponencia mayoritaria, art. 27. Los límites superiores son inclusivos.
const TRAMOS_SALUD = [
    { hasta: 2, empleado: 0.04, independiente: 0.125 },
    { hasta: 3, empleado: 0.045, independiente: 0.13 },
    { hasta: 4, empleado: 0.05, independiente: 0.13 },
    { hasta: 5, empleado: 0.06, independiente: 0.135 },
    { hasta: 10, empleado: 0.07, independiente: 0.14 },
    { hasta: 15, empleado: 0.08, independiente: 0.145 },
    { hasta: 20, empleado: 0.085, independiente: 0.15 },
    { hasta: 25, empleado: 0.09, independiente: 0.155 },
] as const;

export function calcularSalud(perfil: Perfil, ingreso: number) {
    const base = Math.min(25 * MINIMO, perfil === "empleado" ? ingreso : ingreso < MINIMO ? 0 : Math.max(MINIMO, ingreso * 0.4));
    const tarifaVigente = TRAMOS_SALUD[0][perfil];
    const tramo = TRAMOS_SALUD.find(({ hasta }) => base <= hasta * MINIMO) ?? TRAMOS_SALUD[TRAMOS_SALUD.length - 1];
    const tarifaPonencia = tramo[perfil];
    const vigente = Math.round(base * tarifaVigente);
    const ponencia = Math.round(base * tarifaPonencia);
    return { base, tarifaVigente, tarifaPonencia, vigente, ponencia, diferencia: ponencia - vigente };
}

export function calcularRentaLaboral(sueldo: number) {
    const { vigente, ponencia } = calcularSalud("empleado", sueldo);
    const actual = rentaFor(sueldo, 0, "now", vigente);
    const propuesta = rentaFor(sueldo, 0, "new", ponencia);
    return {
        actual,
        propuesta,
        superaTopeVigente: actual.income >= TOPE_DECLARAR_VIGENTE,
        superaTopePonencia: propuesta.income >= TOPE_DECLARAR_PONENCIA || propuesta.taxableUvt > 720,
    };
}

export function calcularIvaEquipo(precio: number, tope: number) {
    const impuesto = Math.round(precio * 0.19);
    const aumento = precio <= tope ? impuesto : 0;
    return { aumento, precioPropuesto: precio + impuesto };
}

export const contrastes = [
    { tema: "Impuesto al patrimonio", estado: "Alivio propuesto", tono: "alivio",
        detalle: `La ponencia deroga este impuesto y conserva las obligaciones de años anteriores. ${formatCOP(TOPE_PATRIMONIO)} equivale a 72.000 UVT de 2026, el umbral general de patrimonio líquido al 1 de enero. La derogatoria tendría que entrar en vigor para cambiar el cobro.`, pagina: 577, articulo: "Art. 152" },
    { tema: "Salud si tienes empleo", estado: "Depende de tu sueldo", tono: "cambio",
        detalle: `Con $3.500.000 sigues en 4 % usando las cifras de 2026. El 4,5 % empieza al superar ${formatCOP(2 * MINIMO)} y la escala llega a 9 %. El tramo depende del salario mínimo del año en que rija.`, pagina: 453, articulo: "Art. 27" },
    { tema: "Renta con sueldo de $5 millones", estado: "Depende de tu base", tono: "cambio",
        detalle: `La ponencia baja el umbral general para declarar de 1.400 a 1.040 UVT de ingresos brutos. Para pagar renta, el tramo de 9 % empieza sobre el excedente de 720 UVT de renta líquida gravable. Un sueldo de $5 millones puede activar ambos en el ejemplo de la calculadora. Tus deducciones y otros ingresos pueden cambiar ese resultado.`, pagina: 474, articulo: "Arts. 55 y 60" },
    { tema: "Cerveza de 330 ml al 4 %", estado: "Por confirmar", tono: "pendiente",
        detalle: "Los $160 salen de multiplicar los $40 escritos en cifras por cuatro grados de alcohol. El mismo artículo dice sesenta en letras y la discusión se reabrió durante la votación. La cifra se refiere al impuesto por unidad y el precio al consumidor dependería de cuánto se traslade.", pagina: 463, articulo: "Art. 43" },
    { tema: "SOAT de moto de hasta 200 cc", estado: "Podría aumentar", tono: "cambio",
        detalle: "El Decreto 2497 de 2022, del gobierno Petro, creó una tarifa diferencial cercana a la mitad del precio de referencia de ese momento. La ponencia elimina las tarifas diferenciales financiadas con recursos públicos para pólizas nuevas. La tarifa futura depende de la regulación aplicable.", pagina: 434, articulo: "Art. 20" },
    { tema: "IVA de celulares", estado: "Cambio propuesto", tono: "cambio",
        detalle: `La exclusión actual cubre equipos de hasta 22 UVT (${formatCOP(TOPE_CELULAR)} en 2026). La ponencia derogaría esa exclusión y la tarifa general sería 19 %.`, pagina: 577, articulo: "Art. 152" },
    { tema: "IVA de computadores", estado: "Cambio propuesto", tono: "cambio",
        detalle: `La exclusión actual de portátiles y computadores de escritorio cubre valores de hasta 50 UVT (${formatCOP(TOPE_COMPUTADOR)} en 2026). La ponencia llevaría estas compras a la tarifa general de 19 %.`, pagina: 577, articulo: "Art. 152" },
    { tema: "Diésel y precio del mercado", estado: "Efecto indirecto", tono: "pendiente",
        detalle: "La transición hacia el precio internacional del ACPM empezaría como máximo el primer día del tercer mes calendario siguiente a la entrada en vigor. El mes y el ajuste dependen de cuándo rija la ley y de los precios de referencia. La ponencia no fija cuánto cambiaría tu mercado.", pagina: 437, articulo: "Art. 21" },
    { tema: "Beneficio para megaproyectos", estado: "Alivio condicionado", tono: "alivio",
        detalle: "En el RUGE los mínimos habituales van de 2,58 a 8,14 millones de UVT según el sector (unos $135.125 a $426.324 millones en 2026). Para certificados de adhesión de 2027 se reduce a la mitad el mínimo de cada sector, desde unos $67.562 millones. Para proyectos calificados, la renta sería 20 % si arrancan en 2027 o 2028 y 26 % desde 2029. La estabilidad duraría 16 años y ciertos dividendos a no residentes tributarían al 8 %.", pagina: 506, articulo: "Arts. 918 y 920 propuestos del E.T." },
    { tema: "Salud si eres independiente", estado: "Depende de tu base", tono: "cambio",
        detalle: `Hoy la tarifa es 12,5 %. La ponencia la mantendría hasta 2 salarios mínimos de base de cotización, pasaría a 13 % por encima de ese umbral y llegaría a 15,5 % al superar 20 mínimos de base. El tramo se determina con el IBC de la planilla, que suele calcularse sobre el 40 % del ingreso pertinente.`, pagina: 453, articulo: "Art. 27" },
] as const;
