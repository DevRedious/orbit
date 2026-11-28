// The pull request catalog: the list, the review overlay and the GitHub connection prompt, one file per area.
import activity from './pulls/activity'
import connect from './pulls/connect'
import diff from './pulls/diff'
import list from './pulls/list'
import mobile from './pulls/mobile'
import overlay from './pulls/overlay'
import review from './pulls/review'

export default {
  /** GitHub's state of a pull request, as a small pill. */
  state: {
    open: 'Open',
    draft: 'Draft',
    merged: 'Merged',
    closed: 'Closed',
  },
  /** The state of a pull request linked to a task. */
  taskState: {
    open: 'Open PR',
    paused: 'Paused PR',
    merged: 'Merged PR',
    closed: 'Closed PR',
  },
  /** The checks dot of a pull request card in chat. */
  cardChecks: {
    success: 'Checks success',
    failure: 'Checks failure',
    pending: 'Checks pending',
  },
  openOnGithub: 'Open on GitHub',
  close: 'Close',
  cancel: 'Cancel',
  retry: 'Retry',
  refresh: 'Refresh',
  discard: 'Discard',
  delete: 'Delete',
  noAnswer: 'GitHub did not answer. Try again.',
  activity,
  connect,
  diff,
  list,
  mobile,
  overlay,
  review,
} as const
