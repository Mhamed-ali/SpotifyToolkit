module.exports = {
    root: true,
    env: { browser: true, es2022: true },
    parserOptions: { ecmaVersion: 'latest', sourceType: 'module', ecmaFeatures: { jsx: true } },
    settings: { react: { version: 'detect' } },
    plugins: ['react-refresh'],
    extends: [
        'eslint:recommended',
        'plugin:react/recommended',
        'plugin:react/jsx-runtime',
        'plugin:react-hooks/recommended'
    ],
    ignorePatterns: ['dist'],
    rules: {
        'no-unused-vars': ['error', { ignoreRestSiblings: true }],
        'react/prop-types': 'off',
        'react-refresh/only-export-components': 'error'
    },
    overrides: [{ files: ['tests/**', 'vite.config.js', '.eslintrc.cjs'], env: { node: true } }]
};
