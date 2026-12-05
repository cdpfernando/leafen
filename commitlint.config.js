export default {
  extends: ["@commitlint/config-conventional"],
  // Merge commits are skipped by parent count (scripts/commits-lib.ts); every other commit is
  // linted, whatever its header looks like (AD-012).
  defaultIgnores: false,
};
