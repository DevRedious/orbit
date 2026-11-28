/** The phone app's own wording for a pull request, where it differs from the web. */
export default {
  back: 'Back',
  notFound: 'Pull request not found, or your GitHub account cannot see it.',
  fileGone: 'This file is not in the pull request any more.',
  reviewPending_one: 'Review ({{count}} pending)',
  reviewPending_other: 'Review ({{count}} pending)',
  tabs: {
    files: 'Files',
    // {{number}}: how many files changed
    filesCount: 'Files {{number}}',
    overview: 'Overview',
  },
  // the fold of machine-made files
  setAside: 'Set aside {{number}}',
  setAsideLabel_one: 'Set aside, {{count}} files',
  setAsideLabel_other: 'Set aside, {{count}} files',
  // read by screen readers on the open threads of the summary
  nextThread_one: '{{count}} open, open the next',
  nextThread_other: '{{count}} open, open the next',
  thread: 'Thread',
  merged: {
    body: '{{head}} is merged into {{base}}.',
    keepBranch: 'Keep branch',
    branchNotDeleted: 'Branch not deleted',
  },
  // the foot of a thread in the diff
  diff: {
    more: '{{number}} more',
    tapToOpen: 'Tap to open',
  },
} as const
