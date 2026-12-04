/**
 * Conventional Commits: <type>: <short summary>
 * Examples: "feat: Add product catalog endpoints", "fix: Handle Fake Store timeouts".
 *
 * `subject-case` is disabled so summaries may start with a capital letter
 * (the conventional preset rejects "feat: Init repo" by default).
 */
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'subject-case': [0],
    'header-max-length': [2, 'always', 100],
  },
};
