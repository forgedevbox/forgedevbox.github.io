import { describe, expect, it } from 'vitest';
import {
  buildEmailPayload,
  buildVCardPayload,
  buildWifiPayload,
  escapeWifiField,
  isDarkHexColor,
  svgToDataUri,
} from '@/lib/qrHelpers';

describe('QR Code Payload Builders & Helpers', () => {
  it('escapes special characters and builds Wi-Fi payloads cleanly', () => {
    expect(escapeWifiField('My;Home:WiFi\\Net')).toBe('My\\;Home\\:WiFi\\\\Net');
    expect(
      buildWifiPayload({
        ssid: 'Office;WiFi',
        password: 'p@ss:word',
        encryption: 'WPA',
        hidden: true,
      })
    ).toBe('WIFI:T:WPA;S:Office\\;WiFi;P:p@ss\\:word;H:true;;');

    expect(
      buildWifiPayload({
        ssid: 'GuestOpen',
        password: 'ignored',
        encryption: 'nopass',
        hidden: false,
      })
    ).toBe('WIFI:T:nopass;S:GuestOpen;;');
  });

  it('builds valid vCard 3.0 and mailto payloads', () => {
    const vcard = buildVCardPayload({
      fullName: 'Ada Lovelace',
      org: 'Analytical Co',
      title: 'Lead',
      phone: '+1-555-0142',
      email: 'ada@example.com',
      url: 'https://forgedevbox.github.io/',
    });
    expect(vcard).toContain('BEGIN:VCARD');
    expect(vcard).toContain('FN:Ada Lovelace');
    expect(vcard).toContain('END:VCARD');

    const mail = buildEmailPayload({
      to: 'team@example.com',
      subject: 'Hello World',
      body: 'Line 1',
    });
    expect(mail).toBe('mailto:team%40example.com?subject=Hello%20World&body=Line%201');
  });

  it('encodes SVG markup into UTF-8 base64 data URI', () => {
    const uri = svgToDataUri('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    expect(uri.startsWith('data:image/svg+xml;base64,')).toBe(true);
    const decoded = atob(uri.replace('data:image/svg+xml;base64,', ''));
    expect(decoded).toBe('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  });

  it('detects foreground brightness for high-contrast transparent checkerboards', () => {
    expect(isDarkHexColor('#0f172a')).toBe(true);
    expect(isDarkHexColor('#000')).toBe(true);
    expect(isDarkHexColor('#ffffff')).toBe(false);
    expect(isDarkHexColor('#e2e8f0')).toBe(false);
  });
});
