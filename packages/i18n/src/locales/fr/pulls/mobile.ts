import type { Translation } from '../../../types'
import type source from '../../en/pulls/mobile'

export default {
  back: 'Retour',
  notFound: 'Pull request introuvable, ou votre compte GitHub ne peut pas la voir.',
  fileGone: 'Ce fichier ne fait plus partie de la pull request.',
  reviewPending_one: 'Revue ({{count}} en attente)',
  reviewPending_other: 'Revue ({{count}} en attente)',
  tabs: {
    files: 'Fichiers',
    filesCount: 'Fichiers {{number}}',
    overview: 'Aperçu',
  },
  setAside: 'Mis de côté {{number}}',
  setAsideLabel_one: 'Mis de côté, {{count}} fichier',
  setAsideLabel_other: 'Mis de côté, {{count}} fichiers',
  nextThread_one: '{{count}} ouvert, ouvrir le suivant',
  nextThread_other: '{{count}} ouverts, ouvrir le suivant',
  thread: 'Fil',
  merged: {
    body: '{{head}} est fusionnée dans {{base}}.',
    keepBranch: 'Conserver la branche',
    branchNotDeleted: 'Branche non supprimée',
  },
  diff: {
    more: '{{number}} de plus',
    tapToOpen: 'Touchez pour ouvrir',
  },
} satisfies Translation<typeof source>
