import MHConference from "../../MHConference";

export default class IceFailedHandling {
  constructor( conference: MHConference );
  start: () => void;
  cancel: () => void;
}
