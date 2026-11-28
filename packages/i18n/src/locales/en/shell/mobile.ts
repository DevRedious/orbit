// The phone app's own text (apps/mobile) around the app frame, where the web words it differently or has no such text.
export default {
  mobile: {
    signOut: 'Sign out',
    drawer: {
      closeMenu: 'Close menu',
      longPressToMove: 'Long press to move',
    },
    workspaces: {
      title: 'Workspaces',
    },
    noWorkspace: {
      description: 'You have no workspace. Create one, or ask an admin to invite you.',
    },
    legal: {
      privacyPolicy: 'Privacy policy',
      termsOfService: 'Terms of service',
    },
    accountMenu: {
      // {{error}} is the reason, a full sentence.
      logOutFailed: 'Could not log out. {{error}}',
      // A presence and the line under it, for screen readers: "Do not disturb. No notifications".
      optionWithHint: '{{label}}. {{hint}}',
    },
    customStatus: {
      removeEmoji: 'Remove emoji',
      clearAfterValue: 'Clear after: {{value}}',
      updateFailed: 'Could not update your status. {{error}}',
    },
    home: {
      // A card's link, for screen readers: "View all: Overdue".
      viewAllOf: 'View all: {{title}}',
    },
    activity: {
      markAllFailed: 'Could not mark all read',
      unreadItem: 'Unread. {{title}}',
    },
    errorBoundary: {
      description: 'This part of Orbit stopped working. Try again, or restart the app.',
    },
    // The saved session could not be checked at launch; {{server}} is its host name.
    sessionOffline: {
      description: '{{server}} could not verify this session. Check your connection and retry.',
    },
    stateView: {
      loadFailed: 'Could not load',
    },
    labelTip: {
      about: 'About {{label}}',
    },
    // Alerts and errors of the app's data hooks.
    alerts: {
      tasks: {
        changed: 'Task changed',
        changedShowingLatest: 'Someone else changed this task. Showing the latest version; try again.',
        changedTryAgain: 'Someone else changed that task. Try again.',
        parentFailed: 'Could not change the parent',
        markDuplicateFailed: 'Couldn’t mark as duplicate',
        unmarkDuplicateFailed: 'Couldn’t unmark as duplicate',
        updateFailed: 'Task update failed',
        addRelationFailed: 'Couldn’t add the relation',
        removeRelationFailed: 'Couldn’t remove the relation',
        reorderProjectsFailed: 'Could not reorder the projects.',
        logTimeFailed: 'Couldn’t log the time',
        saveTimeEntryFailed: 'Couldn’t save the time entry',
        deleteTimeEntryFailed: 'Couldn’t delete the time entry',
      },
      mail: {
        startFailed: 'The message could not be started.',
        replySending: 'Your reply to this conversation is being sent. Undo it in the Outbox to change it.',
      },
      docs: {
        pageNotLoaded: 'The page is not loaded yet.',
      },
      account: {
        // {{size}} and {{limit}} are file sizes: "1.2 MB".
        pictureTooLarge: 'This picture is {{size}}; the limit is {{limit}}. Crop it closer or pick a smaller one.',
        statusFailed: 'Could not update your status',
        tryAgain: 'Try again.',
        signInAgainToConfirm: 'Sign out and sign in again to confirm this change.',
      },
      chat: {
        blockDescription: 'Their messages are hidden from you, and they cannot send you direct messages. You can unblock them in Account settings.',
        blockFailed: 'Could not block {{name}}',
        unblockFailed: 'Could not unblock {{name}}',
      },
    },
  },
} as const
