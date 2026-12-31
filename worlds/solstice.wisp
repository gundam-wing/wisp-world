; SOLSTICE  /  120-Fold Icosahedral Geodesic & Thurston Nil Optical Sanctuary
; Pure Lisp F-Rep weaves an icosahedral minimal-surface relic hovering over a
; Gray-Scott living caldera under alien twilight & gentle curved-space lensing.

(defscene scene (p)
  (let ((q (translate p (vec3 0 (m (div 13 5)) 0))))
    (smooth-union
      (pipe
        (sphere q (add (m (div 11 5)) (mul (m (div 1 8)) (sin (mul "t" (rad/s 1))))))
        (gyroid (rotate-y q (mul "t" (rad/s (div 1 4)))) (freq (div 14 5)))
        (m (div 1 9)))
      (union
        (capsule (icosa-fold (rotate-y q (mul "t" (rad/s (div 1 6)))))
                 (vec3 0 0 (m (div 11 5)))
                 (vec3 (m (div 7 10)) (m (div 7 10)) (m (div 11 5)))
                 (m (div 1 11)))
        (kifs (rotate-y (translate p (vec3 0 (m (div 1 2)) 0)) (mul "t" (rad/s (div 1 8))))
              (add (rad (div 2 5)) (rad (mul (pct 10) (sin (rad (div "t" (sec 3)))))))
              (vec3 (m (div 9 5)) (m (div 7 5)) (m (div 8 5)))))
      (m (div 1 4)))))

(defun material (p)
  (let ((v (add (pct 50) (mul (pct 50) (sin (add (mul (coord-y p) (rad/m 3)) (mul "t" (rad/s 1))))))))
    (blend (rgb (pct 65) (pct 22) (pct 78))
           (rgb (pct 96) (pct 66) (pct 32))
           v)))

(defun sun-direction () (vec3 (sub 0 5) 2 (sub 0 9)))
(defun sun-power () (div 13 10))
(defun sky () (rgb (pct 72) (pct 26) (pct 64)))
(defun terrain () (turbulence "x"))
(defun relief () 74)
(defun tide () 38)

(defkernel weather (pulse 4))
(defkernel erosion (mul "water" "slope"))
(defkernel growth (mul (sub 1 "slope") "water"))
(defkernel adaptation (mix "offspring" "water" (pct 25)))

(defun ground-enabled () 1)
(defun metalness () 62)
(defun sky-haze () 8)
(defun impact-rings () 0)

; Alien twilight + Bismuth thin-film iridescence + Gray-Scott coral + subtle Nil curvature.
(defun roughness () 18)
(defun iridescence () 96)
(defun film-thickness () 320)
(defun emission () 24)
(defun clearcoat () 75)
(defun sky-mood () 3)
(defun fog-density () 40)
(defun god-rays () 72)
(defun caustics () 65)
(defun curvature () 16)
(defun exposure () 110)
(defun sim-mode () 1)
(defun sim-steps () 4)
(defun reef-relief () 55)
(defun biolum () 62)
(defun audio-root () 41)
(defun audio-scale () 2)
(defun audio-density () 50)
(defun audio-timbre () 72)
