export function inCidr(ip: string, cidr: string): boolean {
  if (ip.includes(":")) return false;
  const [netStr, maskStr] = cidr.split("/");
  if (netStr === undefined || maskStr === undefined) return false;

  const ipNum = ipv4ToInt(ip);
  const netNum = ipv4ToInt(netStr);
  const maskBits = Number(maskStr);
  if (
    ipNum === null ||
    netNum === null ||
    !Number.isInteger(maskBits) ||
    maskBits < 0 ||
    maskBits > 32
  )
    return false;

  const mask = maskBits === 0 ? 0 : (~0 << (32 - maskBits)) >>> 0;
  return (ipNum & mask) === (netNum & mask);
}

export function inCidrAny(ip: string, cidrList: string): boolean {
  const cidrs = cidrList.split(/[,\s]+/u).filter((c) => c.length > 0);
  if (cidrs.length === 0) return false;
  return cidrs.some((cidr) => inCidr(ip, cidr));
}

function ipv4ToInt(ip: string): number | null {
  const m = ip.trim().match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/u);
  if (!m || m.length !== 5) return null;
  const octets = m.slice(1).map(Number);
  if (octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  // Use multiplication instead of bit shifting to avoid signed integer issues
  return octets.reduce((acc, octet) => acc * 256 + octet, 0) >>> 0;
}
