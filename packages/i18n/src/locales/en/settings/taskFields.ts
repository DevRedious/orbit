/** Task fields (Settings › Task fields): the built-in properties a workspace may turn off, and its custom fields. */
export default {
  taskFields: {
    loadFailedPull: 'Fields could not be loaded. Pull to retry.',
    rowActions: '{{name}}, {{kind}}. Actions',
    builtIn: {
      title: 'Built-in properties',
      description: 'Turn off a property the workspace does not use: tasks, filters and display options stop showing it. Tasks keep their values, and they show again when you turn it back on. Owners and admins change this.',
      /** Keyed by property. */
      properties: {
        milestone: {
          label: 'Milestone',
          help: 'Group a project’s tasks into milestones. Off: tasks, filters, grouping and project settings do not show milestones.',
        },
        cycle: {
          label: 'Cycle',
          help: 'Plan tasks in time-boxed cycles. Off: tasks, filters, grouping and project settings do not show cycles.',
        },
        estimate: {
          label: 'Estimate',
          help: 'Size tasks with points. Off: tasks, filters and ordering do not show estimates.',
        },
      },
      saveFailed: 'Could not save your choice. Try again.',
    },
    notInProject: 'Not in a project',
    inProjects_one: 'In {{count}} project',
    inProjects_other: 'In {{count}} projects',
    title: 'Task fields',
    description: 'Custom fields that any project of the workspace can add to its tasks, for example a customer, a customer group or a budget. Add a field to a project in its settings, under Fields.',
    newField: 'New field',
    loading: 'Loading fields…',
    loadFailed: 'Fields could not be loaded.',
    empty: 'No fields yet.',
    actions: 'Actions',
    actionsAria: '{{name}} actions',
    edit: 'Edit',
    delete: 'Delete',
    /** `projects`: where the field is used, as "In 2 projects". */
    deleteTitle: 'Delete {{name}}?',
    deleteDescription: '{{projects}}. Every task loses its value of this field. You cannot undo this.',
    deleteFailed: 'The field could not be deleted.',
    create: 'Create field',
    createFailed: 'The field could not be created. Its name may already be in use.',
    editTitle: 'Edit {{name}}',
    save: 'Save',
    saveFailed: 'The field could not be saved. Its name may be in use, or someone else changed it; try again.',
  },
} as const
