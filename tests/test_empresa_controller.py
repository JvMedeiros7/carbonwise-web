# -*- coding: utf-8 -*-
"""
Testes do cadastro de empresas (opção "1 - Fazer cadastro").

Regressão: cadastrar_empresa chamava a si mesma e pedia os dados de novo
com input(), entrando em recursão infinita. Os testes garantem que a função
só valida e grava, sem input() e sem recursão.
"""

import io
import os
import sys
import unittest
from contextlib import redirect_stdout
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from database.db import banco_dados  # noqa: E402
from controllers import empresa_controller  # noqa: E402
from controllers.empresa_controller import cadastrar_empresa  # noqa: E402


def _sem_input(*_args, **_kwargs):
    raise AssertionError("cadastrar_empresa não deve chamar input()")


class CadastrarEmpresaTest(unittest.TestCase):
    def setUp(self):
        self._backup = {k: dict(v) for k, v in banco_dados.items()}
        self._saida = io.StringIO()
        self._redirect = redirect_stdout(self._saida)
        self._redirect.__enter__()
        self._patch_input = mock.patch("builtins.input", side_effect=_sem_input)
        self._patch_input.start()

    def tearDown(self):
        self._patch_input.stop()
        self._redirect.__exit__(None, None, None)
        banco_dados.clear()
        banco_dados.update(self._backup)

    def test_cadastro_valido_grava_sem_recursao(self):
        original = empresa_controller.cadastrar_empresa
        with mock.patch.object(
            empresa_controller, "cadastrar_empresa", wraps=original
        ) as espiao:
            ok = empresa_controller.cadastrar_empresa("11222333000144", "Transportes Teste", "12")
        self.assertTrue(ok)
        self.assertEqual(espiao.call_count, 1, "a função não pode chamar a si mesma")
        self.assertEqual(
            banco_dados["11222333000144"],
            {"nome": "Transportes Teste", "frota": 12, "consumos": []},
        )

    def test_remove_espacos(self):
        self.assertTrue(cadastrar_empresa("  99888777000166 ", "  Frota Sul  ", " 3 "))
        self.assertEqual(banco_dados["99888777000166"]["nome"], "Frota Sul")
        self.assertEqual(banco_dados["99888777000166"]["frota"], 3)

    def test_cnpj_duplicado(self):
        self.assertTrue(cadastrar_empresa("55444333000122", "Primeira", "1"))
        self.assertFalse(cadastrar_empresa("55444333000122", "Segunda", "2"))
        self.assertEqual(banco_dados["55444333000122"]["nome"], "Primeira")

    def test_cnpj_vazio(self):
        self.assertFalse(cadastrar_empresa("   ", "Empresa", "1"))
        self.assertNotIn("", banco_dados)

    def test_nome_vazio(self):
        self.assertFalse(cadastrar_empresa("10101010000110", "", "1"))
        self.assertNotIn("10101010000110", banco_dados)

    def test_frota_nao_numerica(self):
        self.assertFalse(cadastrar_empresa("20202020000120", "Empresa", "dez"))
        self.assertNotIn("20202020000120", banco_dados)

    def test_frota_negativa(self):
        self.assertFalse(cadastrar_empresa("30303030000130", "Empresa", "-4"))
        self.assertNotIn("30303030000130", banco_dados)


class MenuOpcaoUmTest(unittest.TestCase):
    """Percorre o menu real: opção 1, dados da empresa e 0 para sair."""

    def setUp(self):
        self._backup = {k: dict(v) for k, v in banco_dados.items()}

    def tearDown(self):
        banco_dados.clear()
        banco_dados.update(self._backup)

    def test_opcao_1_cadastra_e_volta_ao_menu(self):
        import main

        entradas = iter(["1", "44555666000177", "Logística Teste", "8", "0"])
        saida = io.StringIO()
        with mock.patch("builtins.input", lambda *_: next(entradas)), redirect_stdout(saida):
            main.main()

        self.assertEqual(banco_dados["44555666000177"]["frota"], 8)
        self.assertIn("Cadastro realizado com sucesso!", saida.getvalue())
        self.assertEqual(saida.getvalue().count("CADASTRO DE EMPRESA"), 0)


if __name__ == "__main__":
    unittest.main()
