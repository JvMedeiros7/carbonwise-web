/**
 * Motor de cálculo da vitrine.
 *
 * Porta fiel de controllers/calculadora_controller.py e das validações de
 * controllers/empresa_controller.py. Os fatores e a ordem da soma são os mesmos
 * do Python; o teste calculo.test.ts compara os dois lados.
 */

/** kg CO2e por unidade de consumo (mesmos valores de FATORES_EMISSAO). */
export const FATORES = {
  energia: 0.08,
  combustivel: 2.68,
  transporte: 0.3,
  residuos: 0.5,
  agua: 0.00034,
} as const

export type Fonte = keyof typeof FATORES

export type Consumo = Record<Fonte, number>

export type FonteInfo = {
  chave: Fonte
  rotulo: string
  unidade: string
  porUnidade: string
  cor: string
}

/** Ordem de exibição: a mesma da assinatura de calcular_co2 no Python. */
export const FONTES: FonteInfo[] = [
  { chave: 'energia', rotulo: 'Energia elétrica', unidade: 'kWh', porUnidade: 'kWh', cor: '#7c5cff' },
  { chave: 'combustivel', rotulo: 'Combustível (diesel)', unidade: 'L', porUnidade: 'litro', cor: '#3d8bff' },
  { chave: 'transporte', rotulo: 'Transporte', unidade: 'km', porUnidade: 'km', cor: '#ff7aa8' },
  { chave: 'residuos', rotulo: 'Resíduos', unidade: 'kg', porUnidade: 'kg', cor: '#c8c8c4' },
  { chave: 'agua', rotulo: 'Água', unidade: 'L', porUnidade: 'litro', cor: '#5f5f5b' },
]

export const CONSUMO_VAZIO: Consumo = { energia: 0, combustivel: 0, transporte: 0, residuos: 0, agua: 0 }

/** calcular_co2 do Python: soma em kg e converte para toneladas (tCO2e). */
export function calcularCo2(c: Consumo): number {
  const kgEnergia = c.energia * FATORES.energia
  const kgCombustivel = c.combustivel * FATORES.combustivel
  const kgTransporte = c.transporte * FATORES.transporte
  const kgResiduos = c.residuos * FATORES.residuos
  const kgAgua = c.agua * FATORES.agua

  const totalKg = kgEnergia + kgCombustivel + kgTransporte + kgResiduos + kgAgua
  return totalKg / 1000
}

export type Relatorio = {
  porFonteKg: Record<Fonte, number>
  totalKg: number
  totalT: number
  porVeiculoT: number | null
}

/** Relatório da empresa: soma o histórico de consumos, fonte a fonte. */
export function gerarRelatorio(consumos: Consumo[], frota: number): Relatorio {
  const porFonteKg: Record<Fonte, number> = { ...CONSUMO_VAZIO }
  let totalT = 0
  for (const c of consumos) {
    for (const f of FONTES) porFonteKg[f.chave] += c[f.chave] * FATORES[f.chave]
    totalT += calcularCo2(c)
  }
  const totalKg = totalT * 1000
  return { porFonteKg, totalKg, totalT, porVeiculoT: frota > 0 ? totalT / frota : null }
}

/* ------------------------------------------------------------------ */
/* Validações (mesmas regras e mensagens do empresa_controller.py)     */
/* ------------------------------------------------------------------ */

export type Resultado<T> = { ok: true; valor: T } | { ok: false; erro: string }

/** Aceita "1.234,5" e "1234.5"; recusa texto e negativos, como registrar_consumo. */
export function lerNumero(texto: string): number | null {
  let t = texto.trim().replace(/\s/g, '')
  if (!t) return 0
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null
  return Number(t)
}

export function validarCadastro(
  cnpj: string,
  nome: string,
  frotaTexto: string,
  cadastrados: Iterable<string> = [],
): Resultado<{ cnpj: string; nome: string; frota: number }> {
  const c = cnpj.trim()
  const n = nome.trim()
  const fr = frotaTexto.trim()
  if (!c) return { ok: false, erro: 'Erro: CNPJ não pode ser vazio.' }
  if ([...cadastrados].includes(c)) return { ok: false, erro: `Erro: CNPJ '${c}' já cadastrado.` }
  if (!n) return { ok: false, erro: 'Erro: Nome não pode ser vazio.' }
  if (!/^[+-]?\d+$/.test(fr))
    return { ok: false, erro: `Erro: '${fr}' não é um número inteiro válido para a frota.` }
  const frota = Number(fr)
  if (frota < 0) return { ok: false, erro: 'Erro: A frota não pode ser negativa.' }
  return { ok: true, valor: { cnpj: c, nome: n, frota } }
}

export function validarConsumo(textos: Record<Fonte, string>): Resultado<Consumo> {
  const consumo: Consumo = { ...CONSUMO_VAZIO }
  for (const f of FONTES) {
    const v = lerNumero(textos[f.chave] ?? '')
    if (v === null) return { ok: false, erro: 'Erro: Os valores de consumo devem ser números válidos.' }
    if (v < 0) return { ok: false, erro: 'Erro: Os valores de consumo não podem ser negativos.' }
    consumo[f.chave] = v
  }
  return { ok: true, valor: consumo }
}

/* ------------------------------------------------------------------ */
/* Formatação pt-BR                                                    */
/* ------------------------------------------------------------------ */

export const fmt = (n: number, casas = 2) =>
  n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })

export const fmtNum = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 5 })
