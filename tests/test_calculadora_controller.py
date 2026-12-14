# -*- coding: utf-8 -*-
"""Testes do motor de cálculo de CO2 (kg convertidos para toneladas)."""

import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from controllers.calculadora_controller import FATORES_EMISSAO, calcular_co2  # noqa: E402


class CalcularCo2Test(unittest.TestCase):
    def test_tudo_zero(self):
        self.assertEqual(calcular_co2(0, 0, 0, 0, 0), 0)

    def test_cada_fonte_isolada(self):
        self.assertAlmostEqual(calcular_co2(1000, 0, 0, 0, 0), 0.08)
        self.assertAlmostEqual(calcular_co2(0, 1000, 0, 0, 0), 2.68)
        self.assertAlmostEqual(calcular_co2(0, 0, 1000, 0, 0), 0.3)
        self.assertAlmostEqual(calcular_co2(0, 0, 0, 1000, 0), 0.5)
        self.assertAlmostEqual(calcular_co2(0, 0, 0, 0, 1000), 0.00034)

    def test_soma_das_fontes(self):
        # 500 kWh e 150 L, primeiro consumo da empresa de exemplo do banco
        esperado = (500 * 0.08 + 150 * 2.68) / 1000
        self.assertAlmostEqual(calcular_co2(500, 150, 0, 0, 0), esperado)

    def test_fatores(self):
        self.assertEqual(
            FATORES_EMISSAO,
            {"energia": 0.08, "combustivel": 2.68, "transporte": 0.3, "residuos": 0.5, "agua": 0.00034},
        )


if __name__ == "__main__":
    unittest.main()
