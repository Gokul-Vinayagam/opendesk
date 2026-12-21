export async function capture() {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
  try {
    const v = document.createElement('video');
    v.muted = true;
    v.srcObject = stream;
    await v.play();
    const c = document.createElement('canvas');
    const scale = Math.min(1, 2400 / Math.max(v.videoWidth, v.videoHeight));
    c.width = v.videoWidth * scale;
    c.height = v.videoHeight * scale;
    c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height);
    return c;
  } finally {
    stream.getTracks().forEach((t) => t.stop());
  }
}
