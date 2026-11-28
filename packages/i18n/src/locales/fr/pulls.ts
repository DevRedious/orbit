import type { Translation } from '../../types'
import type source from '../en/pulls'
import activity from './pulls/activity'
import connect from './pulls/connect'
import diff from './pulls/diff'
import list from './pulls/list'
import mobile from './pulls/mobile'
import overlay from './pulls/overlay'
import review from './pulls/review'

export default {
  state: {
    open: 'Ouverte',
    draft: 'Brouillon',
    merged: 'Fusionnée',
    closed: 'Fermée',
  },
  taskState: {
    open: 'PR ouverte',
    paused: 'PR en pause',
    merged: 'PR fusionnée',
    closed: 'PR fermée',
  },
  cardChecks: {
    success: 'Vérifications réussies',
    failure: 'Vérifications en échec',
    pending: 'Vérifications en cours',
  },
  openOnGithub: 'Ouvrir sur GitHub',
  close: 'Fermer',
  cancel: 'Annuler',
  retry: 'Réessayer',
  refresh: 'Actualiser',
  discard: 'Abandonner',
  delete: 'Supprimer',
  noAnswer: 'GitHub n’a pas répondu. Réessayez.',
  activity,
  connect,
  diff,
  list,
  mobile,
  overlay,
  review,
} satisfies Translation<typeof source>
