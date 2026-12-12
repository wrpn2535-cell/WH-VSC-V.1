import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: [
      'dist/**/*',
      'dist-server/**/*',
      'dist-standalone/**/*',
      'dev-dist/**/*',
      'node_modules/**/*',
      'V:*/**/*',
    ],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
