import securityRules from '@firebase/eslint-plugin-security-rules';

export default [
  { ignores: ['dist/**/*', 'node_modules/**/*', 'rust/**/*', 'services/**/*'] },
  securityRules.configs['flat/recommended']
];
