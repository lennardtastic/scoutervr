export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    // allow `spike` for throwaway feasibility experiments
    'type-enum': [
      2,
      'always',
      [
        'build',
        'chore',
        'ci',
        'docs',
        'feat',
        'fix',
        'perf',
        'refactor',
        'revert',
        'style',
        'test',
        'spike',
      ],
    ],
  },
};
