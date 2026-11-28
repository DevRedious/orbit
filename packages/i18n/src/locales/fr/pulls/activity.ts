import type { Translation } from '../../../types'
import type source from '../../en/pulls/activity'

export default {
  label: 'Activité',
  verb: {
    approved: 'a approuvé',
    changes_requested: 'a demandé des modifications',
    reviewed: 'a relu',
    commented: 'a commenté',
  },
  tasks: 'Tâches',
  threads: 'Fils',
  allResolved: 'Tous les fils sont résolus.',
  noThreads: 'Aucun commentaire sur le code pour l’instant.',
  hideResolved_one: 'Masquer {{count}} fil résolu',
  hideResolved_other: 'Masquer {{count}} fils résolus',
  showResolved_one: 'Afficher {{count}} fil résolu',
  showResolved_other: 'Afficher {{count}} fils résolus',
  conversation: 'Conversation',
  loading: 'Chargement…',
  noConversation: 'Aucune revue ni aucun commentaire pour l’instant.',
  outsideDiff: 'Commentaires hors du diff',
  comments_one: '{{count}} commentaire',
  comments_other: '{{count}} commentaires',
  forYou: 'Pour vous',
  description: 'Description',
  opened: '<author>{{login}}</author>a ouvert cette pull request',
  noDescription: 'Aucune description.',
  showLess: 'Afficher moins',
  showAll: 'Tout afficher',
} satisfies Translation<typeof source>
