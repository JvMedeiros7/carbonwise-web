# carbonwise

Pegada de carbono de frotas. Aplicação de linha de comando em **Python**, com camadas **MVC**, que cadastra empresas, registra consumos e calcula as emissões em **toneladas de CO₂ equivalente (tCO₂e)**. Tem também uma **vitrine web** que roda o mesmo cálculo no navegador.

**Vitrine:** https://jvmedeiros7.github.io/carbonwise-web/

> Projeto acadêmico do 1º período de Análise e Desenvolvimento de Sistemas na [CESAR School](https://www.cesar.school/), feito em equipe (créditos abaixo).

## Funcionalidades (linha de comando)

- Cadastrar empresa (CNPJ, nome e frota de veículos)
- Ver os benefícios da aplicação
- Registrar consumo de combustível (L) e energia elétrica (kWh)
- Atualizar a frota de uma empresa
- Excluir empresa

## Como o cálculo funciona

`controllers/calculadora_controller.py` converte cada consumo em kg de CO₂e pelo seu fator de emissão, soma tudo e divide por 1000 para chegar em toneladas.

| Fonte | Fator (kg CO₂e) |
|---|---|
| Energia elétrica | 0,08 por kWh |
| Combustível (diesel) | 2,68 por litro |
| Transporte | 0,30 por km |
| Resíduos | 0,50 por kg |
| Água | 0,00034 por litro |

Os fatores foram definidos pela equipe como referência didática.

## Arquitetura

```
carbonwise/
├── main.py           # ponto de entrada e laço do menu
├── controllers/      # regras de negócio: empresas e cálculo de CO₂
├── models/           # schema da empresa
├── views/            # menu e relatórios no terminal
├── database/         # banco em memória (dicionários)
├── utils/            # validações
├── tests/            # testes com unittest
└── web/              # vitrine estática (Vite + TypeScript)
```

## Como executar

Requer Python 3. Não há dependências externas.

```bash
git clone https://github.com/JvMedeiros7/carbonwise-web.git
cd carbonwise-web
python main.py
```

Testes:

```bash
python -m unittest discover -s tests -v
```

## Vitrine web

A pasta `web/` tem uma página estática com o mesmo fluxo do terminal: cadastro da empresa, registro de consumos e relatório com o total em tCO₂e, a divisão por fonte e a média por veículo.

A lógica de cálculo foi reescrita em TypeScript (`web/src/calculo.ts`) em vez de rodar o Python no navegador com Pyodide. Motivo: a página inteira pesa cerca de 15 kB comprimidos e abre na hora, inclusive no celular, enquanto o Pyodide baixaria vários megabytes só para fazer cinco multiplicações. Para o TypeScript não se afastar do Python, o teste `web/src/calculo.test.ts` lê os fatores direto do arquivo Python e executa `calcular_co2` com dezenas de entradas, exigindo exatamente o mesmo resultado.

```bash
cd web
npm ci
npm run dev     # http://localhost:5180
npm test        # paridade com o Python e validações
npm run build   # gera web/dist
```

A publicação no GitHub Pages é feita pelo workflow `.github/workflows/pages.yml` a cada push na `main`, depois de rodar os testes das duas linguagens.

## Correção do cadastro

Na entrega original, a opção "1 - Fazer cadastro" nunca terminava: `cadastrar_empresa` pedia os dados de novo com `input()` e chamava a si mesma, em recursão infinita. Agora o menu coleta os dados e a função só valida (CNPJ, nome, frota inteira e não negativa) e grava. Os testes em `tests/test_empresa_controller.py` cobrem o cadastro, os erros de validação e o fluxo completo do menu pela opção 1.

## Equipe

Projeto desenvolvido em equipe por:

- **João Vitor de Medeiros Castro Ferreira** ([@JvMedeiros7](https://github.com/JvMedeiros7))
- **Laura Brayner** ([@laurabrayner](https://github.com/laurabrayner))
- **Carlos Eduardo (Cadu) Melo e Silva**
- **João Guilherme Dornelas** ([@vdornelass](https://github.com/vdornelass))
- **Anderson Campos Pedrosa Santos** ([@acampospsantos](https://github.com/acampospsantos))

Cada integrante ficou responsável por um módulo: integração e menu, motor de cálculo, cadastro, registro de consumo, relatórios e manutenção de dados. O repositório original da equipe é [laurabrayner/CarbonWise](https://github.com/laurabrayner/CarbonWise); o histórico de commits foi mantido aqui.

Depois da entrega, João Vitor corrigiu o cadastro, escreveu os testes e criou a vitrine web.
