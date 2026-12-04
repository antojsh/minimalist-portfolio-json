import { MINIMO, PONENCIA, TOPE_CELULAR, TOPE_COMPUTADOR, TOPE_PATRIMONIO, calcularIvaEquipo } from "@/lib/impacto-rescate";
import { UVT_2026 } from "@/lib/ley-rescate";
import { formatCOP, formatNumber } from "@/lib/uvt";

export interface Campo {
    id: string;
    etiqueta: string;
    tipo: "pesos" | "numero" | "opcion";
    ejemplo: number;
    minimo?: number;
    maximo?: number;
    paso?: number;
    opciones?: { valor: number; etiqueta: string }[];
}

export interface Escenario {
    id: string;
    titulo: string;
    descripcion: string;
    fuente: { href: string; etiqueta: string };
    campos: Campo[];
    calcular: (valores: Record<string, number>) => { cifra: string; etiqueta: string; detalle: string };
}

interface Grupo {
    id: string;
    titulo: string;
    resumen: string;
    escenarios: Escenario[];
}

const articulo = (numero: string, pagina: number) => ({ href: `${PONENCIA}#page=${pagina}`, etiqueta: `Art. ${numero} de la ponencia` });
const pesos = (id: string, etiqueta: string, ejemplo: number, minimo = 0): Campo => ({ id, etiqueta: `${etiqueta} (COP)`, tipo: "pesos", ejemplo, minimo });
const numero = (id: string, etiqueta: string, ejemplo: number, minimo: number, maximo: number, paso = 1): Campo => ({ id, etiqueta, tipo: "numero", ejemplo, minimo, maximo, paso });
const opciones = (id: string, etiqueta: string, ejemplo: number, pares: [number, string][]): Campo => ({
    id, etiqueta, tipo: "opcion", ejemplo, opciones: pares.map(([valor, etiqueta]) => ({ valor, etiqueta })),
});
const cambio = (valor: number) => `${Math.round(valor) > 0 ? "+" : ""}${formatCOP(Math.round(valor) || 0)}`;
const comparar = (antes: number, despues: number) => `${formatCOP(antes)} → ${formatCOP(despues)}`;
const TOPE_BOLETA = 4 * UVT_2026;
const TOPE_EMPRESA = 38_000 * UVT_2026;

export const gruposRescate: Grupo[] = [
    {
        id: "ingresos", titulo: "Trabajo e ingresos", resumen: "Salud, renta y subsidio familiar",
        escenarios: [
            {
                id: "subsidio-familiar", titulo: "Subsidio de la caja de compensación",
                descripcion: "Comprueba los topes de la cuota monetaria si tienes personas a cargo que cumplen los requisitos.",
                fuente: articulo("33", 457),
                campos: [pesos("sueldo", "Remuneración mensual", 3_000_000), pesos("pareja", "Ingreso mensual de tu pareja", 2_500_000),
                    numero("horas", "Horas trabajadas al mes", 160, 0, 744)],
                calcular({ sueldo, pareja, horas }) {
                    const cumpleVigente = sueldo > 0 && horas >= 96 && sueldo <= 4 * MINIMO && sueldo + pareja <= 6 * MINIMO;
                    const cumplePropuesta = cumpleVigente && sueldo <= 2 * MINIMO && sueldo + pareja <= 3 * MINIMO;
                    const etiqueta = cumplePropuesta ? "Cumples los topes en ambos escenarios"
                        : cumpleVigente ? "Cumples hoy y quedarías por fuera con la propuesta" : "Tu caso queda por fuera de los requisitos evaluados";
                    return { cifra: cumplePropuesta ? "Se mantendría" : cumpleVigente ? "Podrías perderla" : "Fuera de los topes", etiqueta,
                        detalle: `La ponencia pide al menos 96 horas, hasta ${formatCOP(2 * MINIMO)} de remuneración y hasta ${formatCOP(3 * MINIMO)} de ingresos en pareja. Hoy los topes son 4 y 6 salarios mínimos.` };
                },
            },
        ],
    },
    {
        id: "compras", titulo: "Compras y planes", resumen: "Tecnología, envíos, boletas y hospedaje",
        escenarios: [
            {
                id: "iva-equipos", titulo: "IVA de celulares y computadores",
                descripcion: "Compara una compra local al mismo precio base antes de IVA.", fuente: articulo("152", 577),
                campos: [opciones("tipo", "Equipo", TOPE_CELULAR, [[TOPE_CELULAR, "Celular o tableta"], [TOPE_COMPUTADOR, "Computador personal"]]),
                    pesos("precio", "Precio sin IVA", 1_000_000, 1)],
                calcular({ tipo, precio }) {
                    const { aumento, precioPropuesto } = calcularIvaEquipo(precio, tipo);
                    return { cifra: cambio(aumento), etiqueta: "IVA adicional por equipo",
                        detalle: `${comparar(precioPropuesto - aumento, precioPropuesto)} en total. La exclusión vigente aplica hasta ${formatCOP(tipo)}.` };
                },
            },
            {
                id: "boletas", titulo: "IVA de boletas",
                descripcion: "Para entradas de cine, eventos deportivos, culturales o recreación familiar hoy excluidas de IVA.", fuente: articulo("51", 471),
                campos: [pesos("precio", "Precio de cada boleta", 250_000, 1), numero("cantidad", "Cantidad de boletas", 2, 1, 500)],
                calcular({ precio, cantidad }) {
                    const iva = precio > TOPE_BOLETA ? precio * cantidad * 0.19 : 0;
                    return { cifra: cambio(iva), etiqueta: "IVA adicional en tus boletas",
                        detalle: `${comparar(precio * cantidad, precio * cantidad + iva)} en total. El 19 % aplicaría cuando cada entrada supere ${formatCOP(TOPE_BOLETA)} (4 UVT).` };
                },
            },
            {
                id: "envios-internacionales", titulo: "Compras internacionales",
                descripcion: "Para envíos de hasta US$200 con exclusión actual de IVA por un tratado aplicable y sin fines comerciales.", fuente: articulo("152", 577),
                campos: [pesos("base", "Base aduanera para IVA", 300_000, 1),
                    opciones("excluida", "¿Hoy aplica la exclusión?", 1, [[1, "Sí, y el bien tendría tarifa general"], [0, "Ya paga el 19 % de IVA"]])],
                calcular({ base, excluida }) {
                    const iva = base * 0.19;
                    return { cifra: cambio(iva * excluida), etiqueta: "IVA adicional estimado",
                        detalle: `IVA estimado de ${comparar(excluida ? 0 : iva, iva)}. La ponencia retira la exclusión por envío. El arancel, el flete y otros cobros tienen sus propias reglas.` };
                },
            },
            {
                id: "alojamiento", titulo: "Alojamiento por plataformas",
                descripcion: "Para reservas por plataforma en Colombia con anfitriones personas naturales no responsables de IVA. Incluye la limpieza obligatoria y deja por fuera la comisión que la app cobra al huésped por separado.", fuente: articulo("72", 484),
                campos: [pesos("precio", "Total de la reserva sujeto al impuesto", 500_000, 1),
                    opciones("aplica", "¿El anfitrión cumple el supuesto?", 1, [[1, "Sí, persona natural elegible"], [0, "El anfitrión es responsable de IVA"]])],
                calcular({ precio, aplica }) {
                    const incat = aplica ? precio * 0.16 : 0;
                    return { cifra: cambio(incat), etiqueta: "Impuesto al consumo propuesto",
                        detalle: aplica ? `${formatCOP(precio + incat)} con el impuesto, antes de la comisión al huésped. El prestador debe estar por debajo de 3.500 UVT de ingresos de actividades gravadas tanto en el año anterior como en el actual.`
                            : "El INCAT se propone para ciertos alojamientos de personas naturales no responsables de IVA. La reserva puede tener otros impuestos." };
                },
            },
        ],
    },
    {
        id: "bebidas", titulo: "Cerveza y bebidas azucaradas", resumen: "Impuesto por unidad y por cantidad",
        escenarios: [
            {
                id: "cerveza", titulo: "Componente específico de la cerveza",
                descripcion: "Selecciona una tarifa para explorar la discrepancia del documento. El impuesto puede trasladarse solo en parte al precio.", fuente: articulo("43", 463),
                campos: [numero("volumen", "Tamaño de la cerveza (ml)", 330, 1, 10_000), numero("grados", "Alcohol (% vol.)", 4, 0, 100, 0.1),
                    numero("cantidad", "Cantidad de cervezas", 6, 1, 5_000),
                    opciones("tarifa", "Escenario por grado en 330 ml", 40, [[40, "$40, cifra de la ponencia"], [60, "$60, monto escrito en letras"]])],
                calcular({ volumen, grados, cantidad, tarifa }) {
                    const impuesto = volumen / 330 * grados * tarifa;
                    return { cifra: cambio(impuesto * cantidad), etiqueta: "Componente adicional para esta cantidad",
                        detalle: `${formatCOP(impuesto)} por unidad en el escenario elegido. La redacción consolidada de la votación sigue pendiente de confirmación.` };
                },
            },
            {
                id: "azucaradas", titulo: "Impuesto de bebidas azucaradas",
                descripcion: "Usa el azúcar añadido de la etiqueta por cada 100 ml. La cuenta es para bebidas listas para tomar sujetas al impuesto.", fuente: articulo("67", 482),
                campos: [numero("volumen", "Tamaño de la bebida (ml)", 400, 1, 10_000), numero("azucar", "Azúcar añadida (g por 100 ml)", 4.5, 0, 100, 0.1)],
                calcular({ volumen, azucar }) {
                    const vigente = azucar >= 9 ? 68 : azucar >= 5 ? 40 : 0;
                    const propuesta = azucar >= 9 ? 72 : azucar >= 4 ? 43 : 0;
                    return { cifra: cambio((propuesta - vigente) * volumen / 100), etiqueta: "Cambio del impuesto por unidad",
                        detalle: `${comparar(vigente * volumen / 100, propuesta * volumen / 100)} de impuesto. El umbral del primer cobro pasaría de 5 a 4 g de azúcar añadida por 100 ml.` };
                },
            },
        ],
    },
    {
        id: "transporte", titulo: "Transporte", resumen: "SOAT, combustibles e impuesto al carbono",
        escenarios: [
            {
                id: "soat", titulo: "Renovación del SOAT diferencial",
                descripcion: "Compara lo que pagaste con una cotización o un valor hipotético para una póliza nueva.", fuente: articulo("20", 434),
                campos: [pesos("actual", "Prima o total de hoy", 340_000, 1), pesos("escenario", "Prima o total del escenario", 500_000, 1)],
                calcular({ actual, escenario }) {
                    return { cifra: cambio(escenario - actual), etiqueta: "Diferencia por póliza en tu escenario",
                        detalle: "La ponencia elimina las tarifas diferenciales financiadas con recursos públicos, incluidas las de motos de hasta 200 cc. Usa dos valores comparables. Los números de ejemplo son hipotéticos y la tarifa futura aún debe definirse." };
                },
            },
            {
                id: "combustible", titulo: "Si cambia el precio del combustible",
                descripcion: "Compara tu gasto mensual si cambia el precio por galón de gasolina o ACPM. Ingresa un valor negativo si el precio baja.", fuente: articulo("21", 437),
                campos: [numero("galones", "Consumo mensual (galones)", 30, 0, 100_000, 0.1), pesos("diferencia", "Cambio por galón", 500, -100_000)],
                calcular({ galones, diferencia }) {
                    return { cifra: cambio(galones * diferencia), etiqueta: "Cambio mensual de combustible",
                        detalle: `Equivale a ${cambio(galones * diferencia * 12)} al año si mantienes el consumo. La transición de gasolina y ACPM se basa en referencias internacionales. El ejemplo usa el cambio que tú indicas.` };
                },
            },
            {
                id: "carbono", titulo: "Impuesto al carbono por galón",
                descripcion: "Consulta la tarifa total propuesta para gasolina o ACPM. La simulación usa la UVT de 2026 y asume que el combustible está gravado.", fuente: articulo("64", 478),
                campos: [opciones("combustible", "Combustible", 0, [[0, "ACPM"], [1, "Gasolina"]]),
                    opciones("anio", "Año de la propuesta", 0, [[0, "2027"], [1, "2028"], [2, "2029"], [3, "2030 en adelante"]]),
                    numero("galones", "Cantidad de galones", 30, 1, 100_000, 0.1)],
                calcular({ combustible, anio, galones }) {
                    const tarifaUvt = [[0.0127, 0.0166, 0.0206, 0.0245], [0.011, 0.0144, 0.0178, 0.0212]][combustible][anio];
                    const tarifa = tarifaUvt * UVT_2026;
                    return { cifra: formatCOP(tarifa * galones), etiqueta: "Componente total en tus galones",
                        detalle: `${formatCOP(tarifa)} por galón en pesos de referencia. La tarifa en dinero se actualizaría con la UVT del año y este componente es solo una parte del precio.` };
                },
            },
        ],
    },
    {
        id: "patrimonio-empresa", titulo: "Patrimonio y empresas", resumen: "Impuesto al patrimonio, sobretasa y RUGE",
        escenarios: [
            {
                id: "patrimonio", titulo: "Impuesto al patrimonio desde 2027",
                descripcion: "Para personas naturales residentes en el régimen general. Usa los valores fiscales de activos, deudas y vivienda principal al 1 de enero.", fuente: articulo("152", 577),
                campos: [pesos("activos", "Valor fiscal de todos tus activos", 5_000_000_000), pesos("deudas", "Deudas deducibles", 500_000_000),
                    pesos("vivienda", "Vivienda principal incluida en activos", 450_000_000)],
                calcular({ activos, deudas, vivienda }) {
                    if (vivienda > activos) return { cifra: "Revisa los activos", etiqueta: "La vivienda supera el total ingresado", detalle: "Incluye el valor de tu vivienda dentro de los activos totales." };
                    const patrimonio = Math.max(0, activos - deudas);
                    const exclusion = activos ? Math.min(12_000 * UVT_2026, vivienda * patrimonio / activos) : 0;
                    const base = patrimonio - exclusion;
                    const tramo1 = Math.max(0, Math.min(base, 122_000 * UVT_2026) - TOPE_PATRIMONIO);
                    const tramo2 = Math.max(0, base - 122_000 * UVT_2026);
                    const actual = tramo1 * 0.005 + tramo2 * 0.01;
                    return { cifra: comparar(actual, 0), etiqueta: "Régimen vigente desde 2027 → derogatoria propuesta",
                        detalle: `Patrimonio líquido de ${formatCOP(patrimonio)}. El umbral general es ${formatCOP(TOPE_PATRIMONIO)}. Se considera la exclusión de vivienda hasta 12.000 UVT de valor patrimonial neto y se conservan las obligaciones previas a 2027.` };
                },
            },
            {
                id: "sobretasa", titulo: "Sobretasa de renta empresarial",
                descripcion: "Para sociedades a la tarifa general del 35 %, fuera de las sobretasas sectoriales. El ejercicio usa la misma renta líquida en ambos escenarios.", fuente: articulo("75", 489),
                campos: [pesos("base", "Renta líquida gravable anual", 2_000_000_000)],
                calcular({ base }) {
                    const sobretasa = base >= TOPE_EMPRESA ? base * 0.05 : 0;
                    return { cifra: cambio(sobretasa), etiqueta: "Sobretasa anual antes de descuentos",
                        detalle: `${comparar(base * 0.35, base * 0.35 + sobretasa)} de impuesto en este ejercicio. Si la base alcanza ${formatCOP(TOPE_EMPRESA)}, aplica la sobretasa a toda la base de 2027 a 2030.` };
                },
            },
            {
                id: "ruge", titulo: "Régimen para grandes inversiones (RUGE)",
                descripcion: "Revisa el mínimo de un proyecto nuevo según su sector. La adhesión requiere requisitos adicionales y certificado.", fuente: articulo("918 y 920 del Estatuto propuesto", 506),
                campos: [pesos("inversion", "Inversión nueva", 100_000_000_000),
                    opciones("sector", "Sector propuesto", 2_580_000, [[8_140_000, "Infraestructura, energía y recursos"], [5_530_000, "Industria y economía digital"], [2_580_000, "Agroindustria, turismo y servicios"]]),
                    opciones("adhesion", "Certificado de adhesión", 0.5, [[0.5, "Expedido en 2027"], [1, "Después de 2027"]]),
                    opciones("renta", "Inicio de ejecución", 20, [[20, "2027 o 2028"], [26, "Desde 2029"]])],
                calcular({ inversion, sector, adhesion, renta }) {
                    const minimo = sector * adhesion * UVT_2026;
                    return { cifra: inversion >= minimo ? "Alcanza el mínimo" : "Por debajo del mínimo", etiqueta: `${formatCOP(minimo)} de inversión mínima (${formatNumber(sector * adhesion)} UVT)`,
                        detalle: `Si el proyecto califica y obtiene el certificado, la tarifa inicial sería ${renta} %. La estabilidad sería de 16 años y ciertos dividendos a no residentes tendrían una tarifa de 8 %.` };
                },
            },
        ],
    },
];

export const escenarios = gruposRescate.flatMap((grupo) => grupo.escenarios);
