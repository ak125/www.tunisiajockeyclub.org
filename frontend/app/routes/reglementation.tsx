import { redirect } from "react-router";

export async function loader() {
  return redirect("/reglementation/rating/simple");
}
