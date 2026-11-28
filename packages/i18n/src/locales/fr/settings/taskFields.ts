import type { Translation } from '../../../types'
import type source from '../../en/settings/taskFields'

export default {
  taskFields: {
    loadFailedPull: 'Impossible de charger les champs. Tirez pour réessayer.',
    rowActions: '{{name}}, {{kind}}. Actions',
    builtIn: {
      title: 'Propriétés intégrées',
      description: 'Désactivez une propriété dont l’espace de travail ne se sert pas : les tâches, les filtres et les options d’affichage ne la montrent plus. Les tâches gardent leurs valeurs, qui réapparaissent quand vous la réactivez. Les propriétaires et les administrateurs modifient ce réglage.',
      /** Keyed by property. */
      properties: {
        milestone: {
          label: 'Jalon',
          help: 'Regroupez les tâches d’un projet en jalons. Désactivé : les tâches, les filtres, les regroupements et les paramètres des projets n’affichent plus les jalons.',
        },
        cycle: {
          label: 'Cycle',
          help: 'Planifiez les tâches dans des cycles de durée fixe. Désactivé : les tâches, les filtres, les regroupements et les paramètres des projets n’affichent plus les cycles.',
        },
        estimate: {
          label: 'Estimation',
          help: 'Évaluez les tâches en points. Désactivé : les tâches, les filtres et le tri n’affichent plus les estimations.',
        },
      },
      saveFailed: 'Impossible d’enregistrer votre choix. Réessayez.',
    },
    notInProject: 'Dans aucun projet',
    inProjects_one: 'Dans {{count}} projet',
    inProjects_other: 'Dans {{count}} projets',
    title: 'Champs des tâches',
    description: 'Des champs personnalisés que chaque projet de l’espace de travail peut ajouter à ses tâches, par exemple un client, un groupe de clients ou un budget. Ajoutez un champ à un projet dans ses paramètres, sous Champs.',
    newField: 'Nouveau champ',
    loading: 'Chargement des champs…',
    loadFailed: 'Impossible de charger les champs.',
    empty: 'Aucun champ pour l’instant.',
    actions: 'Actions',
    actionsAria: 'Actions pour {{name}}',
    edit: 'Modifier',
    delete: 'Supprimer',
    /** `projects`: where the field is used, as "In 2 projects". */
    deleteTitle: 'Supprimer {{name}} ?',
    deleteDescription: '{{projects}}. Chaque tâche perd sa valeur pour ce champ. Cette action est irréversible.',
    deleteFailed: 'Impossible de supprimer le champ.',
    create: 'Créer le champ',
    createFailed: 'Impossible de créer le champ. Son nom est peut-être déjà utilisé.',
    editTitle: 'Modifier {{name}}',
    save: 'Enregistrer',
    saveFailed: 'Impossible d’enregistrer le champ. Son nom est peut-être déjà utilisé, ou quelqu’un d’autre l’a modifié ; réessayez.',
  },
} satisfies Translation<typeof source>
