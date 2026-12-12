import Composer from "../shared/Composer";

export default function EmailBroadcast(props) {
  return <Composer {...props} channel="Email" />;
}
