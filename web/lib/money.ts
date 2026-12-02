// Money helpers. All amounts are integer cents (sen). RM 8.50 = 850.
// String-based only: parseFloat("8.70") * 100 would give 869.999...

export function formatRM(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(cents));
  const ringgit = Math.floor(abs / 100);
  const sen = String(abs % 100).padStart(2, "0");
  return `${sign}RM ${ringgit}.${sen}`;
}

export function parseRM(input: string): number {
  const cleaned = input.trim().replace(/^RM\s*/i, "").replace(/,/g, "");
  const sign = cleaned.startsWith("-") ? -1 : 1;
  const digits = cleaned.replace(/^-/, "");
  const [ringgitPart, senPart = ""] = digits.split(".");
  const ringgit = ringgitPart === "" ? 0 : Number.parseInt(ringgitPart, 10);
  const senRounded = senPart === "" ? 0 : Number.parseInt(senPart.padEnd(2, "0").slice(0, 2), 10);
  if (Number.isNaN(ringgit) || Number.isNaN(senRounded)) return 0;
  return sign * (ringgit * 100 + senRounded);
}
