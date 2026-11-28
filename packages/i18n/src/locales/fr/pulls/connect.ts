import type { Translation } from '../../../types'
import type source from '../../en/pulls/connect'

export default {
  askAdmin: 'Demandez à un propriétaire ou à un administrateur de l’espace de travail.',
  openSettings: 'Ouvrir les paramètres GitHub',
  needsRecreate: 'Pour relire les pull requests dans Orbit, mettez à niveau l’application GitHub de cet espace de travail.',
  unavailable: 'Cet espace de travail n’a pas encore d’application GitHub.',
  broken: 'GitHub n’accepte plus votre connexion. Reconnectez-vous pour voir cette pull request.',
  connectToSee: 'Connectez GitHub pour voir cette pull request.',
  reconnect: 'Reconnecter GitHub',
  connect: 'Connecter GitHub',
  startFailed: 'La connexion n’a pas pu démarrer. Réessayez.',
} satisfies Translation<typeof source>
