import type React from 'react';
import { interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { SPRING_PREMIUM, springProgress } from '../physics.ts';
import { interpolatePose3D, type DevicePose3D } from './types.ts';

export type AppleDeviceFinish =
  | 'titanium'
  | 'natural-titanium'
  | 'desert-titanium'
  | 'black-titanium'
  | 'white-titanium'
  | 'space-black'
  | 'silver';

interface AppleDeviceFrameProps {
  device: 'iphone-pro' | 'macbook-pro';
  finish?: AppleDeviceFinish;
  width: number;
  animateEntrance?: boolean;
  startFrame?: number;
  /** Render authentic iOS status bar (9:41, signal, Wi-Fi, battery) around Dynamic Island on iPhone */
  showStatusBar?: boolean;
  /** Icon/text tone for the iOS status bar ('dark' on light apps, 'light' on dark apps) */
  statusBarTone?: 'dark' | 'light';
  /** Optional keyframed 3D camera/device motion (rotateX, rotateY, rotateZ, translateX/Y/Z, scale) */
  poses3D?: DevicePose3D[];
  /**
   * Elements that physically lift & pop OUT of the device screen in 3D space (translateZ > 0, overflow visible).
   * Great for floating notification cards, zoomed callouts, badges, and interactive handoffs.
   */
  floatingOverlay?: React.ReactNode;
  children: React.ReactNode;
}

interface TitaniumPalette {
  rimLight: string;
  rimMid: string;
  rimDark: string;
  rimHighlight: string;
  edgeGrad: string;
  buttonGrad: string;
  antenna: string;
}

function getIphoneFinish(finish: AppleDeviceFinish): TitaniumPalette {
  switch (finish) {
    case 'black-titanium':
    case 'space-black':
      return {
        rimLight: '#5a606e',
        rimMid: '#2a2e37',
        rimDark: '#12141a',
        rimHighlight: 'rgba(255,255,255,0.42)',
        edgeGrad: 'linear-gradient(180deg, #3c414d 0%, #1d2027 25%, #343944 52%, #181a20 78%, #2e333d 100%)',
        buttonGrad: 'linear-gradient(180deg, #565c6a 0%, #272b34 50%, #444a57 100%)',
        antenna: 'rgba(12, 14, 18, 0.72)',
      };
    case 'desert-titanium':
      return {
        rimLight: '#e3cbb5',
        rimMid: '#b59478',
        rimDark: '#6e5642',
        rimHighlight: 'rgba(255,248,240,0.78)',
        edgeGrad: 'linear-gradient(180deg, #d7bca3 0%, #9b7d63 26%, #cfb298 52%, #7d624b 78%, #bea085 100%)',
        buttonGrad: 'linear-gradient(180deg, #e7d0bc 0%, #9e8167 52%, #c9ab91 100%)',
        antenna: 'rgba(92, 70, 52, 0.45)',
      };
    case 'white-titanium':
    case 'silver':
      return {
        rimLight: '#ffffff',
        rimMid: '#d5dae2',
        rimDark: '#969eaa',
        rimHighlight: 'rgba(255,255,255,0.92)',
        edgeGrad: 'linear-gradient(180deg, #f3f5f8 0%, #c0c6d0 28%, #e8ecf2 54%, #a6aeb9 80%, #d9dfe7 100%)',
        buttonGrad: 'linear-gradient(180deg, #ffffff 0%, #b8bfca 52%, #e2e6ed 100%)',
        antenna: 'rgba(130, 138, 150, 0.42)',
      };
    case 'natural-titanium':
    case 'titanium':
    default:
      return {
        rimLight: '#ddd7cd',
        rimMid: '#9f988d',
        rimDark: '#5b564e',
        rimHighlight: 'rgba(255,252,246,0.74)',
        edgeGrad: 'linear-gradient(180deg, #cbc5bb 0%, #868076 26%, #bfb9af 52%, #6d6860 78%, #aca69c 100%)',
        buttonGrad: 'linear-gradient(180deg, #ded8ce 0%, #8a847a 52%, #bfb9ae 100%)',
        antenna: 'rgba(68, 63, 56, 0.48)',
      };
  }
}

/**
 * Studio-Grade 3D Apple Hardware Frames (iPhone 16 Pro & MacBook Pro M4).
 * - Multi-layer CNC brushed titanium/aluminum 3D chassis extrusion (smooth gleaming side edge when tilted)
 * - Ultra-thin accurate bezels, micro-chamfer highlights, antenna bands, sculpted 3D buttons, optical camera lenses
 * - Authentic iOS status bar + Dynamic Island on iPhone; anodized hinge recess, thumb-scoop & rubber feet on MacBook Pro
 * - Tilt-reactive OLED/Liquid Retina glass softbox reflections & studio ambient shadows
 * - Keyframed `poses3D` + true foreground `floatingOverlay` (`translateZ`) for 3D pop-out UI elements
 */
export const AppleDeviceFrame: React.FC<AppleDeviceFrameProps> = ({
  device,
  finish = device === 'macbook-pro' ? 'space-black' : 'natural-titanium',
  width,
  animateEntrance = true,
  startFrame = 0,
  showStatusBar = true,
  statusBarTone = 'dark',
  poses3D,
  floatingOverlay,
  children,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = animateEntrance ? springProgress(frame, fps, startFrame, SPRING_PREMIUM) : 1;
  const pose = interpolatePose3D(frame, poses3D);

  const combinedTranslateY = pose.translateY + (1 - enter) * 52;
  const combinedRotateX = pose.rotateX + (1 - enter) * 14;
  const combinedRotateY = pose.rotateY + (1 - enter) * -10;
  const combinedScale = pose.scale * (0.93 + 0.07 * enter);
  const opacity = interpolate(enter, [0, 0.22, 1], [0, 1, 1]);

  // Studio shadow naturally shifts opposite to 3D tilt
  const shadowX = Math.round(-combinedRotateY * 2.1);
  const shadowY = Math.round(46 + combinedRotateX * 1.25);
  const sheenAngle = 122 + combinedRotateY * 1.2;
  const sheenOffset = 46 + combinedRotateY * 2.6;

  if (device === 'iphone-pro') {
    const height = Math.round(width * 2.065);
    const outerRadius = Math.round(width * 0.162);
    const rimThickness = Math.max(4, Math.round(width * 0.013));
    const bezel = Math.max(8, Math.round(width * 0.023));
    const innerRadius = Math.max(12, outerRadius - rimThickness - bezel);
    const pal = getIphoneFinish(finish);
    const rimAngle = Math.round(135 + combinedRotateY * 2.2);

    const statusColor = statusBarTone === 'light' ? 'rgba(255,255,255,0.92)' : 'rgba(17,21,34,0.88)';
    const islandTop = Math.round(width * 0.028);
    const islandWidth = Math.round(width * 0.268);
    const islandHeight = Math.round(width * 0.068);
    const statusFontSize = Math.max(11, Math.round(width * 0.035));

    // Smooth 10-slice metallic 3D extrusion so tilted side rails look like solid CNC titanium
    const slices = [-1.5, -3, -4.5, -6, -7.5, -9, -10.5, -12, -13.5, -15];

    return (
      <div
        style={{
          perspective: 2400,
          perspectiveOrigin: '50% 50%',
          opacity,
        }}
      >
        <div
          style={{
            position: 'relative',
            width,
            height,
            transformStyle: 'preserve-3d',
            transform: `translate3d(${pose.translateX.toFixed(1)}px, ${combinedTranslateY.toFixed(1)}px, ${pose.translateZ.toFixed(1)}px) rotateX(${combinedRotateX.toFixed(2)}deg) rotateY(${combinedRotateY.toFixed(2)}deg) rotateZ(${pose.rotateZ.toFixed(2)}deg) scale(${combinedScale.toFixed(4)})`,
          }}
        >
          {/* Smooth CNC-Machined Brushed Titanium 3D Side Rail Extrusion */}
          {slices.map((zDepth, idx) => (
            <div
              key={zDepth}
              style={{
                position: 'absolute',
                inset: idx === slices.length - 1 ? 1 : 0,
                borderRadius: outerRadius,
                background: pal.edgeGrad,
                transform: `translateZ(${zDepth}px)`,
                boxShadow:
                  idx === slices.length - 1
                    ? `${shadowX}px ${shadowY}px 96px -18px rgba(10, 14, 28, 0.42), ${Math.round(shadowX * 0.42)}px ${Math.round(shadowY * 0.45)}px 32px -10px rgba(10, 14, 28, 0.22)`
                    : undefined,
                pointerEvents: 'none',
              }}
            />
          ))}

          {/* Sculpted 3D Physical Hardware Buttons (Action, Vol+, Vol-, Power, Camera Control) */}
          {/* Action Button (Left Top) */}
          <div
            style={{
              position: 'absolute',
              left: -3.5,
              top: '16.5%',
              width: 4,
              height: '4.4%',
              borderRadius: '2.5px 0 0 2.5px',
              background: pal.buttonGrad,
              boxShadow: 'inset 1px 0 0 rgba(255,255,255,0.45), -1px 1px 3px rgba(0,0,0,0.22)',
              transform: 'translateZ(-7px)',
            }}
          />
          {/* Volume Up */}
          <div
            style={{
              position: 'absolute',
              left: -3.5,
              top: '23.5%',
              width: 4,
              height: '7.6%',
              borderRadius: '2.5px 0 0 2.5px',
              background: pal.buttonGrad,
              boxShadow: 'inset 1px 0 0 rgba(255,255,255,0.45), -1px 1px 3px rgba(0,0,0,0.22)',
              transform: 'translateZ(-7px)',
            }}
          />
          {/* Volume Down */}
          <div
            style={{
              position: 'absolute',
              left: -3.5,
              top: '33%',
              width: 4,
              height: '7.6%',
              borderRadius: '2.5px 0 0 2.5px',
              background: pal.buttonGrad,
              boxShadow: 'inset 1px 0 0 rgba(255,255,255,0.45), -1px 1px 3px rgba(0,0,0,0.22)',
              transform: 'translateZ(-7px)',
            }}
          />
          {/* Side Power Button (Right) */}
          <div
            style={{
              position: 'absolute',
              right: -3.5,
              top: '26%',
              width: 4,
              height: '12.5%',
              borderRadius: '0 2.5px 2.5px 0',
              background: pal.buttonGrad,
              boxShadow: 'inset -1px 0 0 rgba(255,255,255,0.42), 1px 1px 3px rgba(0,0,0,0.22)',
              transform: 'translateZ(-7px)',
            }}
          />
          {/* iPhone 16 Pro Capacitive Camera Control Flush Button (Right Lower) */}
          <div
            style={{
              position: 'absolute',
              right: -1.8,
              top: '61%',
              width: 2.2,
              height: '7.2%',
              borderRadius: '0 1.5px 1.5px 0',
              background: pal.rimDark,
              boxShadow: 'inset 0 0 1px rgba(255,255,255,0.3)',
              transform: 'translateZ(-7px)',
            }}
          />

          {/* Front Machined Grade-5 Titanium Bevel Frame */}
          <div
            style={{
              position: 'relative',
              width: '100%',
              height: '100%',
              borderRadius: outerRadius,
              padding: rimThickness,
              boxSizing: 'border-box',
              background: `linear-gradient(${rimAngle}deg, ${pal.rimLight} 0%, ${pal.rimMid} 24%, ${pal.rimDark} 50%, ${pal.rimLight} 76%, ${pal.rimMid} 100%)`,
              boxShadow: `inset 0 1.5px 1.5px ${pal.rimHighlight}, inset 0 -1px 2px rgba(0,0,0,0.42)`,
              transformStyle: 'preserve-3d',
            }}
          >
            {/* 4 Authentic Titanium Antenna Band Breaks */}
            {[
              { top: '9.5%', left: 0, width: rimThickness + 1, height: 3.5 },
              { top: '9.5%', right: 0, width: rimThickness + 1, height: 3.5 },
              { bottom: '9.5%', left: 0, width: rimThickness + 1, height: 3.5 },
              { bottom: '9.5%', right: 0, width: rimThickness + 1, height: 3.5 },
            ].map((band, idx) => (
              <div
                key={idx}
                style={{
                  position: 'absolute',
                  ...band,
                  backgroundColor: pal.antenna,
                  pointerEvents: 'none',
                }}
              />
            ))}

            {/* Ultra-Thin Deep Obsidian OLED Glass Bezel + Micro Metallic Inner Chamfer */}
            <div
              style={{
                width: '100%',
                height: '100%',
                borderRadius: outerRadius - rimThickness,
                backgroundColor: '#050608',
                padding: bezel,
                boxSizing: 'border-box',
                position: 'relative',
                boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.12), inset 0 0 8px rgba(0,0,0,0.9)',
                transformStyle: 'preserve-3d',
              }}
            >
              {/* Active OLED Display */}
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  borderRadius: innerRadius,
                  overflow: 'hidden',
                  position: 'relative',
                  backgroundColor: '#FFFFFF',
                }}
              >
                {children}

                {/* Authentic iOS Status Bar around Dynamic Island */}
                {showStatusBar && (
                  <div
                    dir="ltr"
                    style={{
                      position: 'absolute',
                      top: islandTop,
                      left: 0,
                      right: 0,
                      height: islandHeight,
                      paddingInline: Math.round(width * 0.068),
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      color: statusColor,
                      fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif',
                      fontSize: statusFontSize,
                      fontWeight: 600,
                      letterSpacing: '-0.02em',
                      pointerEvents: 'none',
                      zIndex: 19,
                    }}
                  >
                    <span>9:41</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: Math.max(4, Math.round(width * 0.011)) }}>
                      {/* Cellular Signal Bars */}
                      <svg width={statusFontSize * 1.15} height={statusFontSize * 0.8} viewBox="0 0 18 12" fill="currentColor">
                        <rect x="0" y="8" width="3" height="4" rx="1" />
                        <rect x="4.5" y="5.5" width="3" height="6.5" rx="1" />
                        <rect x="9" y="3" width="3" height="9" rx="1" />
                        <rect x="13.5" y="0" width="3" height="12" rx="1" />
                      </svg>
                      {/* Wi-Fi Arc */}
                      <svg width={statusFontSize * 1.05} height={statusFontSize * 0.8} viewBox="0 0 16 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                        <path d="M1.5 4.2C5.2 1.1 10.8 1.1 14.5 4.2" />
                        <path d="M4.2 7.2C6.4 5.3 9.6 5.3 11.8 7.2" />
                        <circle cx="8" cy="10.2" r="1.2" fill="currentColor" stroke="none" />
                      </svg>
                      {/* Battery */}
                      <svg width={statusFontSize * 1.6} height={statusFontSize * 0.82} viewBox="0 0 26 12" fill="none">
                        <rect x="0.8" y="0.8" width="21.4" height="10.4" rx="3" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.2" />
                        <rect x="2.6" y="2.6" width="17.8" height="6.8" rx="1.6" fill="currentColor" />
                        <path d="M23.6 4.1V7.9C24.5 7.5 25 6.8 25 6C25 5.2 24.5 4.5 23.6 4.1Z" fill="currentColor" fillOpacity="0.5" />
                      </svg>
                    </div>
                  </div>
                )}

                {/* Optical Dynamic Island with Sapphire Front Camera Lens & FaceID Dot */}
                <div
                  style={{
                    position: 'absolute',
                    top: islandTop,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    width: islandWidth,
                    height: islandHeight,
                    borderRadius: 999,
                    backgroundColor: '#050608',
                    boxShadow: 'inset 0 0 0 0.75px rgba(255,255,255,0.08), 0 1px 2px rgba(0,0,0,0.35)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingInline: Math.round(islandHeight * 0.3),
                    boxSizing: 'border-box',
                    zIndex: 20,
                  }}
                >
                  {/* Subtle FaceID Infrared Sensor */}
                  <div
                    style={{
                      width: Math.round(islandHeight * 0.34),
                      height: Math.round(islandHeight * 0.34),
                      borderRadius: '50%',
                      background: 'radial-gradient(circle at 40% 40%, #1a1d2b 0%, #07080d 72%)',
                      border: '0.5px solid rgba(255,255,255,0.06)',
                    }}
                  />
                  {/* Sapphire Optical Front Camera Lens */}
                  <div
                    style={{
                      width: Math.round(islandHeight * 0.44),
                      height: Math.round(islandHeight * 0.44),
                      borderRadius: '50%',
                      background:
                        'radial-gradient(circle at 36% 32%, #3b5998 0%, #111c3d 34%, #060914 68%, #020308 100%)',
                      boxShadow: 'inset 0 0 2px rgba(130, 175, 255, 0.55), 0 0 0 1px rgba(255,255,255,0.07)',
                    }}
                  />
                </div>

                {/* Curved Studio Glass Reflection Overlay (reacts to 3D tilt) */}
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: `linear-gradient(${sheenAngle}deg, transparent ${sheenOffset - 22}%, rgba(255,255,255,0.11) ${sheenOffset - 4}%, rgba(255,255,255,0.03) ${sheenOffset + 6}%, transparent ${sheenOffset + 20}%)`,
                    pointerEvents: 'none',
                    zIndex: 18,
                  }}
                />
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: '12%',
                    background: 'linear-gradient(180deg, rgba(255,255,255,0.08) 0%, transparent 100%)',
                    pointerEvents: 'none',
                    zIndex: 18,
                  }}
                />

                {/* iOS Home Indicator */}
                <div
                  style={{
                    position: 'absolute',
                    bottom: Math.round(width * 0.018),
                    left: '50%',
                    transform: 'translateX(-50%)',
                    width: Math.round(width * 0.34),
                    height: Math.max(4, Math.round(width * 0.011)),
                    borderRadius: 999,
                    backgroundColor:
                      statusBarTone === 'light' ? 'rgba(255,255,255,0.68)' : 'rgba(15, 23, 42, 0.28)',
                    zIndex: 20,
                  }}
                />
              </div>
            </div>
          </div>

          {/* 3D Pop-Out Foreground Layer — elements float & break OUTSIDE the phone frame in true 3D */}
          {floatingOverlay && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                transform: 'translateZ(72px)',
                transformStyle: 'preserve-3d',
                pointerEvents: 'none',
                overflow: 'visible',
                zIndex: 60,
              }}
            >
              {floatingOverlay}
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // MacBook Pro M4 (Studio-Grade Anodized Aluminum 3D Unibody + Pop-Out Layer)
  // =========================================================================
  const lidWidth = Math.round(width * 0.845);
  const lidHeight = Math.round(lidWidth * 0.642);
  const lidRadius = Math.round(width * 0.024);
  const deckHeight = Math.max(20, Math.round(width * 0.025));
  const isSilver = finish === 'silver' || finish === 'white-titanium';

  const lidEdgeColor = isSilver ? '#b8c0cc' : '#232730';
  const lidRimGrad = isSilver
    ? 'linear-gradient(135deg, #f3f5f8 0%, #c6cdd8 45%, #e7ebf0 75%, #9ea7b4 100%)'
    : 'linear-gradient(135deg, #525866 0%, #2a2e38 42%, #3f4552 72%, #191c22 100%)';

  // Anisotropic brushed unibody aluminum front-lip gradient (signature Apple edge specular flares!)
  const deckAnisotropicGrad = isSilver
    ? 'linear-gradient(90deg, #9fa7b3 0%, #e4e8ee 3.5%, #cfd5de 10%, #dfe4eb 50%, #cfd5de 90%, #e4e8ee 96.5%, #9fa7b3 100%)'
    : 'linear-gradient(90deg, #1b1e25 0%, #4a505d 3.5%, #2b2f38 10%, #373c47 50%, #2b2f38 90%, #4a505d 96.5%, #1b1e25 100%)';

  const deckUnderGrad = isSilver
    ? 'linear-gradient(180deg, rgba(255,255,255,0.5) 0%, rgba(255,255,255,0) 28%, rgba(0,0,0,0.16) 100%)'
    : 'linear-gradient(180deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0) 24%, rgba(0,0,0,0.45) 100%)';

  const lidSlices = [-1.5, -3, -4.5, -6, -7.5];

  return (
    <div style={{ perspective: 2400, perspectiveOrigin: '50% 50%', opacity }}>
      <div
        style={{
          position: 'relative',
          width,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          transformStyle: 'preserve-3d',
          transform: `translate3d(${pose.translateX.toFixed(1)}px, ${combinedTranslateY.toFixed(1)}px, ${pose.translateZ.toFixed(1)}px) rotateX(${combinedRotateX.toFixed(2)}deg) rotateY(${combinedRotateY.toFixed(2)}deg) rotateZ(${pose.rotateZ.toFixed(2)}deg) scale(${combinedScale.toFixed(4)})`,
        }}
      >
        {/* Display Lid Assembly with True 3D Aluminum Depth */}
        <div
          style={{
            position: 'relative',
            width: lidWidth,
            height: lidHeight,
            transformStyle: 'preserve-3d',
          }}
        >
          {/* Extruded CNC Lid Shell Slices */}
          {lidSlices.map((zDepth, idx) => (
            <div
              key={zDepth}
              style={{
                position: 'absolute',
                inset: 0,
                borderRadius: `${lidRadius}px ${lidRadius}px 3px 3px`,
                backgroundColor: lidEdgeColor,
                transform: `translateZ(${zDepth}px)`,
                boxShadow:
                  idx === lidSlices.length - 1
                    ? `${shadowX}px ${Math.round(shadowY * 0.72)}px 78px -18px rgba(10, 14, 28, 0.38)`
                    : undefined,
                pointerEvents: 'none',
              }}
            />
          ))}

          {/* Front Chamfered Lid Rim */}
          <div
            style={{
              position: 'relative',
              width: '100%',
              height: '100%',
              borderRadius: `${lidRadius}px ${lidRadius}px 3px 3px`,
              padding: 3,
              boxSizing: 'border-box',
              background: lidRimGrad,
              boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.55)',
            }}
          >
            {/* Dark Rubber EPDM Gasket + Glossy Obsidian Glass Bezel */}
            <div
              style={{
                width: '100%',
                height: '100%',
                borderRadius: `${lidRadius - 3}px ${lidRadius - 3}px 2px 2px`,
                backgroundColor: '#050608',
                padding: `${Math.round(width * 0.011)}px ${Math.round(width * 0.011)}px ${Math.round(width * 0.017)}px`,
                boxSizing: 'border-box',
                boxShadow: 'inset 0 0 0 1.5px #181a20',
                position: 'relative',
              }}
            >
              {/* Liquid Retina XDR Screen */}
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  borderRadius: Math.round(width * 0.008),
                  overflow: 'hidden',
                  position: 'relative',
                  backgroundColor: '#FFFFFF',
                }}
              >
                {children}

                {/* Authentic MacBook Pro Camera Notch with Optical Lens */}
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    width: Math.round(lidWidth * 0.145),
                    height: Math.round(width * 0.0185),
                    borderRadius: '0 0 9px 9px',
                    backgroundColor: '#050608',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    zIndex: 20,
                  }}
                >
                  <div
                    style={{
                      width: Math.max(5, Math.round(width * 0.006)),
                      height: Math.max(5, Math.round(width * 0.006)),
                      borderRadius: '50%',
                      background: 'radial-gradient(circle at 38% 35%, #3b5998 0%, #0d1633 45%, #03050a 100%)',
                      boxShadow: 'inset 0 0 1.5px rgba(130, 175, 255, 0.5)',
                    }}
                  />
                </div>

                {/* Subtle Studio Softbox Glass Reflection */}
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: `linear-gradient(${sheenAngle}deg, transparent ${sheenOffset - 24}%, rgba(255,255,255,0.09) ${sheenOffset - 2}%, transparent ${sheenOffset + 18}%)`,
                    pointerEvents: 'none',
                    zIndex: 18,
                  }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Recessed Matte-Black Clutch Hinge Bar */}
        <div
          style={{
            width: Math.round(lidWidth * 0.72),
            height: Math.max(4, Math.round(width * 0.005)),
            background: 'linear-gradient(180deg, #08090c 0%, #1d2028 100%)',
            borderRadius: '0 0 2px 2px',
            boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.8)',
          }}
        />

        {/* Sculpted Unibody Aluminum Base Deck */}
        <div
          style={{
            position: 'relative',
            width,
            height: deckHeight,
            borderRadius: `3px 3px ${Math.round(deckHeight * 0.78)}px ${Math.round(deckHeight * 0.78)}px`,
            backgroundImage: `${deckUnderGrad}, ${deckAnisotropicGrad}`,
            boxShadow: `${shadowX}px 28px 54px -10px rgba(10, 14, 28, 0.36), 0 8px 18px -6px rgba(10, 14, 28, 0.24), inset 0 1px 0 rgba(255,255,255,0.48)`,
          }}
        >
          {/* Concave Precision Thumb-Scoop */}
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: '50%',
              transform: 'translateX(-50%)',
              width: Math.round(width * 0.145),
              height: Math.round(deckHeight * 0.42),
              borderRadius: '0 0 10px 10px',
              background: isSilver
                ? 'linear-gradient(180deg, #8e97a4 0%, #b8c0cc 65%, #e2e6ed 100%)'
                : 'linear-gradient(180deg, #0e1015 0%, #232730 70%, #3d4350 100%)',
              boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.42), 0 1px 0 rgba(255,255,255,0.22)',
            }}
          />

          {/* Subtle Underside Rubber Feet */}
          <div
            style={{
              position: 'absolute',
              bottom: -3,
              left: '7.5%',
              width: Math.round(width * 0.055),
              height: 3.5,
              borderRadius: '0 0 4px 4px',
              backgroundColor: '#111318',
            }}
          />
          <div
            style={{
              position: 'absolute',
              bottom: -3,
              right: '7.5%',
              width: Math.round(width * 0.055),
              height: 3.5,
              borderRadius: '0 0 4px 4px',
              backgroundColor: '#111318',
            }}
          />
        </div>

        {/* 3D Pop-Out Foreground Layer */}
        {floatingOverlay && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              transform: 'translateZ(72px)',
              transformStyle: 'preserve-3d',
              pointerEvents: 'none',
              overflow: 'visible',
              zIndex: 60,
            }}
          >
            {floatingOverlay}
          </div>
        )}
      </div>
    </div>
  );
};
