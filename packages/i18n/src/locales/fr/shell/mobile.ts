export default {
  mobile: {
    signOut: 'Se déconnecter',
    drawer: {
      closeMenu: 'Fermer le menu',
      longPressToMove: 'Appui long pour déplacer',
    },
    workspaces: {
      title: 'Espaces de travail',
    },
    noWorkspace: {
      description: 'Vous n’avez aucun espace de travail. Créez-en un, ou demandez à un administrateur de vous inviter.',
    },
    legal: {
      privacyPolicy: 'Politique de confidentialité',
      termsOfService: 'Conditions d’utilisation',
    },
    accountMenu: {
      logOutFailed: 'Impossible de vous déconnecter. {{error}}',
      optionWithHint: '{{label}}. {{hint}}',
    },
    customStatus: {
      removeEmoji: 'Retirer l’emoji',
      clearAfterValue: 'Effacer après : {{value}}',
      updateFailed: 'Impossible de mettre à jour votre statut. {{error}}',
    },
    home: {
      viewAllOf: 'Tout voir : {{title}}',
    },
    activity: {
      markAllFailed: 'Impossible de tout marquer comme lu',
      unreadItem: 'Non lue. {{title}}',
    },
    errorBoundary: {
      description: 'Cette partie d’Orbit a cessé de fonctionner. Réessayez, ou redémarrez l’application.',
    },
    sessionOffline: {
      description: '{{server}} n’a pas pu vérifier cette session. Vérifiez votre connexion et réessayez.',
    },
    stateView: {
      loadFailed: 'Chargement impossible',
    },
    labelTip: {
      about: 'À propos de {{label}}',
    },
    alerts: {
      tasks: {
        changed: 'Tâche modifiée',
        changedShowingLatest: 'Quelqu’un d’autre a modifié cette tâche. Voici sa dernière version ; réessayez.',
        changedTryAgain: 'Quelqu’un d’autre a modifié cette tâche. Réessayez.',
        parentFailed: 'Impossible de changer la tâche parente',
        markDuplicateFailed: 'Impossible de marquer comme doublon',
        unmarkDuplicateFailed: 'Impossible de retirer le marquage de doublon',
        updateFailed: 'Échec de la mise à jour de la tâche',
        addRelationFailed: 'Impossible d’ajouter la relation',
        removeRelationFailed: 'Impossible de retirer la relation',
        reorderProjectsFailed: 'Impossible de réordonner les projets.',
        logTimeFailed: 'Impossible de saisir le temps',
        saveTimeEntryFailed: 'Impossible d’enregistrer la saisie de temps',
        deleteTimeEntryFailed: 'Impossible de supprimer la saisie de temps',
      },
      mail: {
        startFailed: 'Le message n’a pas pu être créé.',
        replySending: 'Votre réponse à cette conversation est en cours d’envoi. Annulez-la dans la boîte d’envoi pour la modifier.',
      },
      docs: {
        pageNotLoaded: 'La page n’est pas encore chargée.',
      },
      account: {
        pictureTooLarge: 'Cette image fait {{size}} ; la limite est de {{limit}}. Recadrez-la davantage ou choisissez-en une plus petite.',
        statusFailed: 'Impossible de mettre à jour votre statut',
        tryAgain: 'Réessayez.',
        signInAgainToConfirm: 'Déconnectez-vous puis reconnectez-vous pour confirmer cette modification.',
      },
      chat: {
        blockDescription: 'Ses messages vous sont masqués, et cette personne ne peut plus vous envoyer de messages directs. Vous pouvez la débloquer dans les paramètres du compte.',
        blockFailed: 'Impossible de bloquer {{name}}',
        unblockFailed: 'Impossible de débloquer {{name}}',
      },
    },
  },
} as const
