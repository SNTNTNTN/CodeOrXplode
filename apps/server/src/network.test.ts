import type { NetworkInterfaceInfo } from 'node:os';
import { describe, expect, it } from 'vitest';
import { listLanAddresses } from './network.js';

function iface(address: string, family: 'IPv4' | 'IPv6', internal: boolean): NetworkInterfaceInfo {
  return { address, family, internal, netmask: '', mac: '', cidr: null } as NetworkInterfaceInfo;
}

describe('listLanAddresses', () => {
  it('returns only external IPv4 addresses', () => {
    const addresses = listLanAddresses({
      lo: [iface('127.0.0.1', 'IPv4', true)],
      wlan0: [iface('192.168.1.20', 'IPv4', false), iface('fe80::1', 'IPv6', false)],
      eth0: undefined,
    });

    expect(addresses).toEqual(['192.168.1.20']);
  });
});
