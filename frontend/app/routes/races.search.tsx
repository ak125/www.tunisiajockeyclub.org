import { redirect } from "react-router";

// La recherche de courses est remplacée par la liste filtrable /courses.
export function loader() {
  return redirect("/courses", 301);
}
