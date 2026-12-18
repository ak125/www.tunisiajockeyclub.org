import { redirect } from "react-router";

export const loader = async () => {
  return redirect("/reglementation/rating/simple");
};

export default function ReglementationIndex() {
  return null;
}
