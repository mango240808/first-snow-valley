import { Pass } from 'postprocessing';

/**
 * Post-SSR Depth-Aware Snow Overlay Pass
 * - 位于 SSRPass 之后、VolumetricPass / Bloom / AgX 之前
 * - 独立渲染 `snowScene`（三层视差降雪 + 暴雪风丝 + 贴地风吹雪），
 *   彻底杜绝飘雪粒子被主场景 SSR 误判为河面高亮白噪点反光！
 * - 复用 EffectComposer 的单采样 depthTexture，在片元着色器中做线性深度软遮挡，
 *   保持远山/木屋/木桥护栏遮挡关系 100% 精准，并在所有 3 档画质下稳定生效。
 */
export class SnowOverlayPass extends Pass {
  constructor(camera) {
    super('SnowOverlayPass');
    this.camera = camera;
    this.needsDepthTexture = true;
    this.needsSwap = false;
    this.depthTexture = null;
    this.snowScene = null;
    this.syncDepthCb = null;
    this.isIndoor = false;
  }

  bindSnow(snowScene, syncDepthCb) {
    this.snowScene = snowScene || null;
    this.syncDepthCb = typeof syncDepthCb === 'function' ? syncDepthCb : null;
  }

  setIndoor(indoor) {
    this.isIndoor = !!indoor;
  }

  getDepthTexture() {
    return this.depthTexture;
  }

  setDepthTexture(depthTexture) {
    this.depthTexture = depthTexture;
  }

  render(renderer, inputBuffer) {
    if (this.isIndoor || !this.snowScene || !this.camera) return;
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    if (this.syncDepthCb) {
      const w = Math.max(1, inputBuffer?.width || renderer.domElement.width || 1);
      const h = Math.max(1, inputBuffer?.height || renderer.domElement.height || 1);
      this.syncDepthCb(
        this.depthTexture,
        w,
        h,
        this.camera.near || 0.1,
        this.camera.far || 5000,
      );
    }
    renderer.setRenderTarget(this.renderToScreen ? null : inputBuffer);
    renderer.render(this.snowScene, this.camera);
    renderer.autoClear = prevAutoClear;
  }
}
