; AETHER  /  Nested Non-Euclidean Curvatures
; Negative curvature: {4,3,5} Poincare hyperbolic honeycomb (H^3)
; Positive curvature: 4D stereographic S^3 braided Hopf fibration
; Reflected across a flat Euclidean (E^2) mirror pool under polar aurora.

(defscene scene (p)
  (let ((core (translate p (vec3 0 (m (div 13 5)) 0))))
    (smooth-union
      (poincare core (m (div 11 2)) "t")
      (hopf core (m (div 9 5)) "t")
      (m (div 1 4)))))

(defun material (p)
  (let ((band (add (pct 50) (mul (pct 50) (sin (add (mul (coord-y p) (rad/m 1)) (rad (div "t" (sec 2)))))))))
    (blend (rgb (pct 10) (pct 22) (pct 44))
           (rgb (pct 78) (pct 54) (pct 96))
           band)))

(defun sun-direction () (vec3 2 (sub 0 3) (sub 0 10)))
(defun sun-power () (div 6 5))
(defun sky () (rgb (pct 10) (pct 70) (pct 90)))
(defun terrain () (mul (pct 50) (noise (mul "x" 2))))
(defun relief () 45)
(defun tide () 20)

(defun ground-enabled () 0)
(defun metalness () 82)
(defun sky-haze () 0)
(defun impact-rings () 0)

; Iridescent bismuth-opal surfaces under polar Aurora Borealis & Milky Way.
(defun roughness () 14)
(defun iridescence () 96)
(defun film-thickness () 440)
(defun emission () 16)
(defun clearcoat () 82)
(defun sky-mood () 4)
(defun fog-density () 18)
(defun god-rays () 28)
(defun caustics () 72)
(defun exposure () 115)
(defun sim-mode () 0)
(defun audio-root () 40)
(defun audio-scale () 4)
(defun audio-density () 52)
(defun audio-timbre () 78)
