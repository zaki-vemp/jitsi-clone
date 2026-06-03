import MHConference from '../../MHConference';

export default function ComponentsVersions( conference: MHConference ): void;

export default class ComponentsVersions {
  constructor( conference: MHConference );
  processVersions: ( versions: unknown, mucResource: never, mucJid: string ) => void; // TODO:
  getComponentVersion: ( componentName: string ) => string;
}
