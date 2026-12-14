import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  CONSUMO_VAZIO,
  FATORES,
  calcularCo2,
  gerarRelatorio,
  lerNumero,
  validarCadastro,
  validarConsumo,
  type Consumo,
} from './calculo'

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const PY_CALC = resolve(RAIZ, 'controllers/calculadora_controller.py')

function pythonDisponivel(): string | null {
  for (const cmd of ['python3', 'python']) {
    try {
      execFileSync(cmd, ['--version'], { stdio: 'ignore' })
      return cmd
    } catch {
      /* tenta o próximo */
    }
  }
  return null
}
const PY = pythonDisponivel()

describe('paridade com o Python', () => {
  it('usa os mesmos fatores de FATORES_EMISSAO', () => {
    const fonte = readFileSync(PY_CALC, 'utf8')
    const bloco = fonte.slice(fonte.indexOf('FATORES_EMISSAO'), fonte.indexOf('}'))
    const fatoresPy = Object.fromEntries(
      [...bloco.matchAll(/"(\w+)":\s*([\d.]+)/g)].map(([, k, v]) => [k, Number(v)]),
    )
    expect(fatoresPy).toEqual(FATORES)
  })

  it.skipIf(!PY)('calcula exatamente o mesmo número que calcular_co2', () => {
    const casos: Consumo[] = [
      { ...CONSUMO_VAZIO },
      { energia: 500, combustivel: 150, transporte: 0, residuos: 0, agua: 0 },
      { energia: 450, combustivel: 200, transporte: 0, residuos: 0, agua: 0 },
      { energia: 1234.5, combustivel: 987.25, transporte: 4321, residuos: 75.5, agua: 15000 },
    ]
    let semente = 7
    const aleatorio = () => ((semente = (semente * 16807) % 2147483647) / 2147483647) * 10000
    for (let i = 0; i < 40; i++)
      casos.push({
        energia: aleatorio(),
        combustivel: aleatorio(),
        transporte: aleatorio(),
        residuos: aleatorio(),
        agua: aleatorio(),
      })

    const script = [
      'import json, sys',
      `sys.path.insert(0, ${JSON.stringify(RAIZ)})`,
      'from controllers.calculadora_controller import calcular_co2',
      'casos = json.loads(sys.stdin.read())',
      'print(json.dumps([calcular_co2(c["energia"], c["combustivel"], c["transporte"], c["residuos"], c["agua"]) for c in casos]))',
    ].join('\n')
    const saida = execFileSync(PY!, ['-c', script], { input: JSON.stringify(casos), encoding: 'utf8' })
    const doPython: number[] = JSON.parse(saida)
    expect(casos.map(calcularCo2)).toEqual(doPython)
  })
})

describe('calcularCo2', () => {
  it('converte cada fonte de kg para toneladas', () => {
    expect(calcularCo2({ ...CONSUMO_VAZIO, energia: 1000 })).toBeCloseTo(0.08)
    expect(calcularCo2({ ...CONSUMO_VAZIO, combustivel: 1000 })).toBeCloseTo(2.68)
    expect(calcularCo2({ ...CONSUMO_VAZIO, transporte: 1000 })).toBeCloseTo(0.3)
    expect(calcularCo2({ ...CONSUMO_VAZIO, residuos: 1000 })).toBeCloseTo(0.5)
    expect(calcularCo2({ ...CONSUMO_VAZIO, agua: 1000 })).toBeCloseTo(0.00034)
  })
})

describe('gerarRelatorio', () => {
  it('soma o histórico da empresa de exemplo do banco', () => {
    const r = gerarRelatorio(
      [
        { ...CONSUMO_VAZIO, combustivel: 150, energia: 500 },
        { ...CONSUMO_VAZIO, combustivel: 200, energia: 450 },
      ],
      5,
    )
    expect(r.porFonteKg.combustivel).toBeCloseTo(938)
    expect(r.porFonteKg.energia).toBeCloseTo(76)
    expect(r.totalT).toBeCloseTo(1.014)
    expect(r.porVeiculoT).toBeCloseTo(0.2028)
  })

  it('sem frota não divide por zero', () => {
    expect(gerarRelatorio([], 0).porVeiculoT).toBeNull()
  })
})

describe('validações iguais às do empresa_controller', () => {
  it('cadastro válido limpa espaços e converte a frota', () => {
    expect(validarCadastro(' 11222333000144 ', ' Frota Sul ', ' 12 ')).toEqual({
      ok: true,
      valor: { cnpj: '11222333000144', nome: 'Frota Sul', frota: 12 },
    })
  })

  it('recusa CNPJ vazio, duplicado, nome vazio e frota inválida', () => {
    expect(validarCadastro('', 'A', '1')).toMatchObject({ ok: false, erro: 'Erro: CNPJ não pode ser vazio.' })
    expect(validarCadastro('1', 'A', '1', ['1'])).toMatchObject({ ok: false, erro: "Erro: CNPJ '1' já cadastrado." })
    expect(validarCadastro('1', ' ', '1')).toMatchObject({ ok: false, erro: 'Erro: Nome não pode ser vazio.' })
    expect(validarCadastro('1', 'A', 'dez')).toMatchObject({ ok: false })
    expect(validarCadastro('1', 'A', '2.5')).toMatchObject({ ok: false })
    expect(validarCadastro('1', 'A', '-4')).toMatchObject({ ok: false, erro: 'Erro: A frota não pode ser negativa.' })
  })

  it('consumo aceita vírgula decimal e recusa texto e negativos', () => {
    expect(lerNumero('1.234,5')).toBe(1234.5)
    expect(lerNumero('150')).toBe(150)
    expect(lerNumero('')).toBe(0)
    const base = { energia: '', combustivel: '', transporte: '', residuos: '', agua: '' }
    expect(validarConsumo({ ...base, combustivel: 'abc' })).toMatchObject({ ok: false })
    expect(validarConsumo({ ...base, energia: '-1' })).toMatchObject({
      ok: false,
      erro: 'Erro: Os valores de consumo não podem ser negativos.',
    })
    expect(validarConsumo({ ...base, combustivel: '150,5' })).toMatchObject({
      ok: true,
      valor: { ...CONSUMO_VAZIO, combustivel: 150.5 },
    })
  })
})
