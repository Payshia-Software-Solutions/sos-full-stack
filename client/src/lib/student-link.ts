/** The lists that open a student on the Find Student page, with the name on the button that goes back to them. */
const LISTS: [path: RegExp, title: string][] = [
  [/^\/admin\/manage\/student-progress$/, "Student Progress"],
  [/^\/admin\/manage\/student-follow-up(\/\d+)?$/, "Student Follow-up"],
];

/** Find Student with one student open. `from` is the address to go back to. */
export const studentLink = (number: string, from: string) => `/admin/find-student?${new URLSearchParams({ student: number, from })}`;

/** Where the back button goes. Null for an address that is not one of the lists, because anybody can write a link. */
export const backToList = (from: string | null) => {
  const list = from && LISTS.find(([path]) => path.test(from.split(/[?#]/)[0]));
  return list ? { href: from, title: list[1] } : null;
};
