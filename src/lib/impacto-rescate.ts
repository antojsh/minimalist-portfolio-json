import { solidarityRate } from "@/lib/liquidacion";
import { TABLE_241_NOW, taxFromTable, UVT_2026, type Bracket } from "@/lib/ley-rescate";
import { getMinimumWage } from "@/lib/prima";
import { wageAgreement } from "@/lib/salario-minimo";
import { formatCOP } from "@/lib/uvt";

export const IMPACTO_RESCATE_PATH = "/calculadora-ley-de-rescate";
export const IMPACTO_RESCATE_REVIEW = "2026-12-30";
export const LEY_2646_URL = "https://www.alcaldiabogota.gov.co/sisjur/normas/Norma1.jsp?i=195510";
export const CONCILIADO = "https://www.camara.gov.co/wp-content/uploads/2026/12/proyectos-ley/publicaciones/proyecto-36548/FINAL-TEXTO-CONCILIADO_20_12_26_9-PM-1.pdf";
export const CAMARA = "https://www.camara.gov.co/ley-rescate-economico/";
export const CAMARA_APROBACION = "https://www.camara.gov.co/la-camara-de-representantes-aprobo-la-conciliacion-de-la-ley-de-rescate-fiscal/";
export const SENADO_APROBACION = "https://www.senado.gov.co/index.php/el-senado/noticias/7861-plenaria-aprobo-la-conciliacion-de-la-ley-de-rescate-economico";
export const UVT_2027_PROPUESTA = {
    valor: 55_673,
    fuente: "https://www.dian.gov.co/normatividad/Normatividad/Resolucion-000045-23-12-2026.pdf#page=2",
};
export const UMBRAL_SOBRETASA_UVT = 38_000;
export const UMBRAL_PATRIMONIO_UVT = 72_000;
const WAGE_REFERENCE = { ...getMinimumWage(2027), ...(wageAgreement ?? {}) };
export const MINIMO = WAGE_REFERENCE.salary;
export const TOPE_DECLARAR_VIGENTE = 1_400 * UVT_2027_PROPUESTA.valor;
export const TOPE_DECLARAR_CONCILIADO = 1_040 * UVT_2027_PROPUESTA.valor;
export const TOPE_CELULAR = 22 * UVT_2026;
export const TOPE_COMPUTADOR = 50 * UVT_2026;

export type Perfil = "empleado" | "independiente";

export function readRescatePesos(input: string, minimo = 0, maximo = 99_999_999_999_999) {
    const text = input.trim().replace(/^−/, "-");
    if (!/^-?\$?\s*(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(text)) return null;
    const value = Number(text.replace(/[^\d-]/g, ""));
    return value >= minimo && value <= maximo ? value : null;
}

// Art. 25 del conciliado. El tramo se aplica sobre todo el IBC, no solo el exceso.
const TRAMOS_SALUD = [
    { hasta: 3, empleado: 0.04, independiente: 0.125 },
    { hasta: 4, empleado: 0.045, independiente: 0.13 },
    { hasta: 10, empleado: 0.055, independiente: 0.135 },
    { hasta: 20, empleado: 0.06, independiente: 0.14 },
    { hasta: 25, empleado: 0.065, independiente: 0.14 },
] as const;

export function calcularSalud(perfil: Perfil, ingreso: number) {
    const base = Math.min(25 * MINIMO, perfil === "empleado" ? ingreso : ingreso < MINIMO ? 0 : Math.max(MINIMO, ingreso * 0.4));
    const tarifaVigente = TRAMOS_SALUD[0][perfil];
    const tramo = TRAMOS_SALUD.find(({ hasta }) => base <= hasta * MINIMO) ?? TRAMOS_SALUD[TRAMOS_SALUD.length - 1];
    const tarifaConciliado = tramo[perfil];
    const vigente = Math.round(base * tarifaVigente);
    const conciliado = Math.round(base * tarifaConciliado);
    return { base, tarifaVigente, tarifaConciliado, vigente, conciliado, diferencia: conciliado - vigente };
}

// Art. 48, tabla general. La Fuerza Pública tiene una tabla separada.
const TABLE_241_CONCILIADO: Bracket[] = [
    { from: 0, to: 720, rate: 0, plus: 0 },
    { from: 720, to: 1_090, rate: 0.09, plus: 0 },
    { from: 1_090, to: 1_700, rate: 0.19, plus: 33 },
    { from: 1_700, to: 4_100, rate: 0.28, plus: 149 },
    { from: 4_100, to: 8_670, rate: 0.33, plus: 821 },
    { from: 8_670, to: 18_970, rate: 0.35, plus: 2_329 },
    { from: 18_970, to: 31_000, rate: 0.37, plus: 5_934 },
    { from: 31_000, to: Infinity, rate: 0.39, plus: 10_385 },
];

export function calcularRentaLaboral(sueldo: number, dependientes = 0) {
    const { base, vigente, conciliado } = calcularSalud("empleado", sueldo);
    const ingreso = sueldo * 12;
    const pension = base * 12 * (0.04 + solidarityRate(base, WAGE_REFERENCE));
    const uvt = UVT_2027_PROPUESTA.valor;
    const count = Math.max(0, Math.min(4, Math.trunc(dependientes)));

    const liquidar = (saludMensual: number, exentaUvt: number, limiteUvt: number, dependienteUvt: number, tabla: Bracket[]) => {
        const neto = Math.max(0, ingreso - pension - saludMensual * 12);
        const exenta = Math.min(neto * 0.25, exentaUvt * uvt, neto * 0.4, limiteUvt * uvt);
        const deduccion = count * dependienteUvt * uvt; // adición, fuera del límite general
        const taxableUvt = Math.max(0, neto - exenta - deduccion) / uvt;
        const { tax, bracket } = taxFromTable(tabla, taxableUvt);
        return { taxableUvt, tax: Math.round(tax * uvt / 1_000) * 1_000, bracket };
    };

    const actual = liquidar(vigente, 790, 1_340, 72, TABLE_241_NOW);
    const propuesta = liquidar(conciliado, 630, 1_180, 40, TABLE_241_CONCILIADO);
    return {
        actual,
        propuesta,
        superaTopeVigente: ingreso >= TOPE_DECLARAR_VIGENTE,
        superaTopeConciliado: ingreso >= TOPE_DECLARAR_CONCILIADO || propuesta.taxableUvt > 720,
    };
}

export function calcularIvaEquipo(precio: number, tope: number) {
    const impuesto = Math.round(precio * 0.19);
    const aumento = precio <= tope ? impuesto : 0;
    return { aumento, precioPropuesto: precio + impuesto };
}

export const contrastes = [
    { tema: "Impuesto al patrimonio", estado: "Derogatoria", tono: "alivio",
        detalle: "El Congreso aprobó derogarlo sin cancelar obligaciones causadas antes del 1 de enero de 2027.", pagina: 400, articulo: "Art. 166" },
    { tema: "Salud si tienes empleo", estado: "Depende de tu IBC", tono: "cambio",
        detalle: `Se mantiene el 4 % hasta 3 mínimos (${formatCOP(MINIMO * 3)} con el mínimo 2027). Por encima sube por tramos hasta el 6,5 % del IBC.`, pagina: 218, articulo: "Art. 25" },
    { tema: "Renta y obligación de declarar", estado: "Son dos cuentas", tono: "cambio",
        detalle: "El 9 % empieza sobre el excedente de 720 UVT de renta líquida gravable. Para declarar, entre los criterios están los ingresos brutos desde 1.040 UVT o una renta líquida gravable de más de 720 UVT. El año gravable 2026 no cambia.", pagina: 245, articulo: "Arts. 48 y 54" },
    { tema: "Cerveza de 330 ml al 4 %", estado: "$160 de componente fijo", tono: "cambio",
        detalle: "El conciliado fija $40 por cada grado en 330 ml desde mayo de 2027. Los $160 son el componente específico, no un aumento garantizado del precio al público.", pagina: 228, articulo: "Art. 33" },
    { tema: "IVA de celulares y computadores", estado: "Fin de las exclusiones", tono: "cambio",
        detalle: "El conciliado elimina desde enero de 2027 las exclusiones para celulares y tabletas hasta 22 UVT y computadores personales hasta 50 UVT.", pagina: 400, articulo: "Art. 166" },
    { tema: "Salud si eres independiente", estado: "Depende de tu IBC", tono: "cambio",
        detalle: "El 12,5 % se mantiene hasta 3 salarios mínimos de IBC; luego sería 13 %, 13,5 % o 14 %. El tramo se determina con la base de cotización, no con todo lo facturado.", pagina: 218, articulo: "Art. 25" },
    { tema: "Giro de aportes de contratistas", estado: "Desde abril de 2027", tono: "cambio",
        detalle: "Los contratantes comprendidos en el artículo descontarían los aportes a cargo del contratista de sus honorarios y los girarían por PILA. Es un cambio en quién retiene y gira, no una nueva tarifa.", pagina: 396, articulo: "Art. 161" },
    { tema: "Costo de contratar", estado: "Tarifas sobre el exceso", tono: "cambio",
        detalle: "Para empleadores que califiquen, la exoneración cubriría hasta tres salarios mínimos. Las tarifas de salud (15 %), ICBF (5 %) y SENA (3 %) aplican al exceso de la base de cada aporte, con sus propios topes.", pagina: 215, articulo: "Arts. 23 y 25" },
] as const;
