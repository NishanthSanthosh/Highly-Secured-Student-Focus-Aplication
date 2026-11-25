export const theme = {
  brand: "#c2410c",
  brandHover: "#9a3412",
  brandSoft: "#ffedd5",
  line: "#fed7aa",
  page: "#fff7ed",
  panel: "#fffaf5",
  card: "#ffffff",
  text: "#1c1917",
  muted: "#7c6f64",
};

export function firstNameFromUsername(username) {
  if (username === undefined) {
    return "there";
  }
  if (username === null) {
    return "there";
  }
  if (username === "") {
    return "there";
  }

  const parts = String(username).split("@");
  const local = parts[0];
  if (local === undefined) {
    return username;
  }
  if (local === "") {
    return username;
  }
  return local;
}

export function initialFromUsername(username) {
  const name = firstNameFromUsername(username);
  if (name === "") {
    return "S";
  }
  return String(name).charAt(0).toUpperCase();
}
