; SOLSTICE  /  120-Fold Icosahedral Geodesic & Thurston Nil Optical Sanctuary
; Pure Lisp F-Rep weaves an icosahedral minimal-surface relic hovering over a
; Gray-Scott living caldera under alien twilight & gentle curved-space lensing.

(defscene scene (p)
  (let ((q (translate p (vec3 0 (div 13 5) 0))))
    (smooth-union
      (pipe
        (sphere q (add (div 11 5) (mul (div 1 8) (sin "t"))))
        (gyroid (rotate-y q (mul "t" (div 1 4))) (div 14 5))
        (div 1 9))
      (union
        (capsule (icosa-fold (rotate-y q (mul "t" (div 1 6))))
                 (vec3 0 0 (div 11 5))
                 (vec3 (div 7 10) (div 7 10) (div 11 5))
                 (div 1 11))
        (kifs (rotate-y (translate p (vec3 0 (div 1 2) 0)) (mul "t" (div 1 8)))
              (add (div 2 5) (mul (div 1 10) (sin (div "t" 3))))
              (vec3 (div 9 5) (div 7 5) (div 8 5))))
      (div 1 4))))

(defun material (p)
  (let ((v (add (div 1 2) (mul (div 1 2) (sin (add (mul (coord-y p) 3) "t"))))))
    (blend (rgb (div 65 100) (div 22 100) (div 78 100))
           (rgb (div 96 100) (div 66 100) (div 32 100))
           v)))

(defun sun-direction () (vec3 (sub 0 5) 2 (sub 0 9)))
(defun sun-power () (div 13 10))
(defun sky () (rgb (div 72 100) (div 26 100) (div 64 100)))
(defun terrain () (turbulence "x"))
(defun relief () 74)
(defun tide () 38)

(defkernel weather (pulse 4))
(defkernel erosion (mul "water" "slope"))
(defkernel growth (mul (sub 1 "slope") "water"))
(defkernel adaptation (mix "offspring" "water" (div 1 4)))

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
