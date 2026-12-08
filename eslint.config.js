// ESLint (flat config). Objetivo: atrapar errores reales sin bloquear por estilo.
// - Reglas de los hooks de React como error: romperlas causa fallos en tiempo de
//   ejecución (ya pasó con useOrderForm).
// - Lo demás que hoy abunda en el código (any, dependencias de efectos) queda como
//   aviso para irlo reduciendo sin frenar el CI.
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

export default tseslint.config(
  { ignores: ['dist/', 'dev-dist/', 'node_modules/', 'coverage/', 'supabase/functions/', 'api/', 'scripts/', '*.config.*'] },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.serviceworker },
    },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      // alert() ya está prohibido (test de notify); confirm()/prompt() quedan como aviso hasta
      // reemplazarlos por un diálogo propio.
      'no-alert': 'warn',
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['src/**/*.test.{ts,tsx}'],
    languageOptions: { globals: { ...globals.node } },
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },
);
