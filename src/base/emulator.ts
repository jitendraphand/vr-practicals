// Meta's open-source headset emulator (IWER). Loaded only with ?emulate=1.
import { XRDevice, metaQuest3 } from 'iwer';

export async function pretendQuest3() {
  const d = new XRDevice(metaQuest3, { stereoEnabled: false });
  d.installRuntime({ forceInstall: true });
  d.position.set(0, 1.35, 0.6);
  return d;
}
