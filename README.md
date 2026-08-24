# 🌱 CarbonWise

**CarbonWise** é uma aplicação de linha de comando em **Python** que ajuda empresas a medir sua **pegada de carbono**. O sistema cadastra empresas, registra consumos de combustível e energia elétrica e calcula as emissões equivalentes em **toneladas de CO₂ (tCO₂e)**, apoiando decisões mais sustentáveis.

> 📚 Projeto acadêmico desenvolvido **em equipe** na [CESAR School](https://www.cesar.school/).

## ✨ Funcionalidades

- 🏢 **Cadastrar empresa** (CNPJ, nome e frota de veículos)
- ⛽ **Registrar consumo** de combustível (L) e energia elétrica (kWh)
- 🚚 **Atualizar a frota** de uma empresa
- 🧮 **Calcular emissões** de CO₂ a partir de fatores de emissão
- 📊 **Exibir relatórios** e benefícios da adoção de práticas sustentáveis
- 🗑️ **Excluir empresa** do sistema

## 🧮 Como o cálculo funciona

O motor de cálculo converte cada tipo de consumo para CO₂ usando fatores de emissão e soma tudo, convertendo de kg para toneladas:

| Fonte | Fator (kg CO₂e) |
|---|---|
| Energia elétrica | 0,08 / kWh |
| Combustível (diesel) | 2,68 / litro |
| Transporte | 0,30 / km |
| Resíduos | 0,50 / kg |
| Água | 0,00034 / litro |

## 🏗️ Arquitetura (MVC)

O projeto segue o padrão **Model–View–Controller**, separando dados, regras de negócio e apresentação:

```
CarbonWise/
├── main.py                 # Ponto de entrada + menu principal
├── controllers/            # Regras de negócio (empresas e cálculo de CO₂)
├── models/                 # Estrutura de dados (schema da empresa)
├── views/                  # Menu e relatórios exibidos ao usuário
├── database/               # Banco em memória (dicionários)
└── utils/                  # Validações (ex.: CNPJ)
```

## 🚀 Como executar

```bash
git clone https://github.com/JvMedeiros7/CarbonWise.git
cd CarbonWise
python main.py
```

> Requer [Python 3](https://www.python.org/downloads/). Não há dependências externas.

## 👥 Equipe

Projeto desenvolvido colaborativamente por:

- **João Vitor de Medeiros Castro Ferreira** — [@JvMedeiros7](https://github.com/JvMedeiros7)
- **Laura Brayner**
- **Carlos Eduardo (Cadu) Melo e Silva**
- **João Guilherme Dornelas** (vdornelass)
- **Anderson Campos Pedrosa Santos** (antsu)

Cada integrante ficou responsável por um módulo (integração/menu, motor de cálculo, cadastro, registro de consumo, relatórios e manutenção de dados).

---

<sub>Projeto acadêmico — CESAR School. Reorganizado e documentado para portfólio.</sub>
