; ABYSSAL  /  Living Bioluminescent Lenia & Schoen Gyroid Coral Cathedral
; A porous TPMS minimal-surface coral sanctuary colonized by a real-time
; 2D GPU Lenia artificial-life reef pulsing across volcanic ridges and water.

(defscene scene (p)
  (let ((q (translate p (vec3 0 (div 12 5) 0))))
    (smooth-union
      (intersect
        (torus (rotate-y q (mul (div 1 3) (sin (div "t" 4)))) (div 14 5) (div 11 10))
        (shell (gyroid (twist q (div 1 6)) 3) (div 1 5)))
      (smooth-union
        (intersect
          (sphere q (add (div 11 10) (mul (div 1 8) (sin "t"))))
          (shell (gyroid p 4) (div 1 5)))
        (capsule (polar-repeat q 6) (vec3 (div 11 5) (sub 0 3) 0) (vec3 (div 7 4) (div 9 5) 0) (div 1 5))
        (div 2 5))
      (div 2 5))))

(defun material (p)
  (let ((glow (add (div 1 2) (mul (div 1 2) (sin (add (mul (coord-y p) 2) "t"))))))
    (blend (rgb (div 4 100) (div 36 100) (div 54 100))
           (rgb (div 18 100) (div 98 100) (div 90 100))
           glow)))

(defun sun-direction () (vec3 2 1 (sub 0 8)))
(defun sun-power () (div 9 10))
(defun sky () (rgb (div 4 100) (div 32 100) (div 55 100)))
(defun terrain () (add (ridge "x") (wave "x" 4 (div 1 10))))
(defun relief () 78)
(defun tide () 42)

(defkernel weather (mul (noise (sub "x" (mul "t" (div 1 4)))) (pulse 6)))
(defkernel erosion (mul "water" (div 1 2)))
(defkernel growth (mul (sub 1 "slope") (add (div 1 4) (mul "water" (div 3 4)))))
(defkernel adaptation (mix "offspring" "water" (div 1 3)))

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
