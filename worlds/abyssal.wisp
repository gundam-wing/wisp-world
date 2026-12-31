; ABYSSAL  /  Living Bioluminescent Lenia & Schoen Gyroid Coral Cathedral
; A porous TPMS minimal-surface coral sanctuary colonized by a real-time
; 2D GPU Lenia artificial-life reef pulsing across volcanic ridges and water.

(defscene scene (p)
  (let ((q (translate p (vec3 0 (m (div 12 5)) 0))))
    (smooth-union
      (intersect
        (torus (rotate-y q (rad (mul (ratio (div 1 3)) (sin (rad (div "t" (sec 4)))))))
               (m (div 14 5)) (m (div 11 10)))
        (shell (gyroid (twist q (freq (div 1 6))) (freq 3)) (m (div 1 5))))
      (smooth-union
        (intersect
          (sphere q (add (m (div 11 10)) (mul (m (div 1 8)) (sin (mul "t" (rad/s 1))))))
          (shell (gyroid p (freq 4)) (m (div 1 5))))
        (capsule (polar-repeat q (count 6))
                 (vec3 (m (div 11 5)) (m (sub 0 3)) 0)
                 (vec3 (m (div 7 4)) (m (div 9 5)) 0)
                 (m (div 1 5)))
        (m (div 2 5)))
      (m (div 2 5)))))

(defun material (p)
  (let ((glow (add (pct 50) (mul (pct 50) (sin (add (mul (coord-y p) (rad/m 2)) (mul "t" (rad/s 1))))))))
    (blend (rgb (pct 4) (pct 36) (pct 54))
           (rgb (pct 18) (pct 98) (pct 90))
           glow)))

(defun sun-direction () (vec3 2 1 (sub 0 8)))
(defun sun-power () (div 9 10))
(defun sky () (rgb (pct 4) (pct 32) (pct 55)))
(defun terrain () (add (ridge "x") (wave "x" 4 (pct 10))))
(defun relief () 78)
(defun tide () 42)

(defkernel weather (mul (noise (sub "x" (div "t" (sec 4)))) (pulse 6)))
(defkernel erosion (mul "water" (pct 50)))
(defkernel growth (mul (sub 1 "slope") (add (pct 25) (mul "water" (pct 75)))))
(defkernel adaptation (mix "offspring" "water" (ratio (div 1 3))))

(defun ground-enabled () 1)
(defun metalness () 14)
(defun sky-haze () 6)
(defun impact-rings () 0)

; 2D Lenia artificial-life reef coupled into 3D relief & bioluminescent glow.
(defun roughness () 28)
(defun iridescence () 52)
(defun film-thickness () 520)
(defun emission () 42)
(defun clearcoat () 50)
(defun sky-mood () 5)
(defun fog-density () 38)
(defun god-rays () 58)
(defun caustics () 94)
(defun exposure () 118)
(defun sim-mode () 2)
(defun sim-steps () 2)
(defun reef-relief () 72)
(defun biolum () 100)
(defun audio-root () 33)
(defun audio-scale () 5)
(defun audio-density () 58)
(defun audio-timbre () 55)
