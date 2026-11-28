/** A project's pull requests. */
export default {
  filters: {
    open: 'Open',
    review: 'Needs my review',
    mine: 'Mine',
    merged: 'Merged',
    closed: 'Closed',
  },
  empty: {
    open: 'No open pull requests',
    review: 'Nothing waits for your review',
    mine: 'You have no open pull requests',
    merged: 'No merged pull requests',
    closed: 'No closed pull requests',
  },
  title: 'Pull requests',
  projectTitle: '{{project}} · Pull requests',
  search: 'Search pull requests',
  unavailable: 'Pull requests unavailable',
  loading: 'Loading pull requests…',
  noMatch: 'No pull requests match',
  tryOtherWords: 'Try other words.',
  nothingHere: 'GitHub has nothing here for this repository.',
  label: 'Pull requests',
  loadMore: 'Load more',
} as const
