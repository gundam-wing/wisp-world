; HELIOSTAT  /  Brutalist KIFS Solar Observatory & Dispersive Crystal Core
; Monumental Knighty Menger stepped sanctuary with 8-fold polar colonnade
; and a levitating refracting crystal prism over a golden-dawn mirror flat.

(defscene scene (p)
  (let ((q (translate p (vec3 0 (m (div 5 2)) 0))))
    (union
      (stairs-union
        (cut
          (chamfer-union
            (menger (rotate-y (translate p (vec3 0 (m (div 11 5)) 0)) (mul "t" (rad/s (div 1 14)))) (rad (div 1 12)))
            (box (polar-repeat (translate p (vec3 0 (m (div 3 2)) 0)) (count 8))
                 (vec3 (m (div 2 5)) (m (div 12 5)) (m (div 2 5))))
            (m (div 2 5)))
          (sphere q (m (div 13 8))))
        (torus (rotate-x (rotate-y q (mul "t" (rad/s (div 1 5)))) (rad (div 3 5))) (m (div 16 5)) (m (div 1 5)))
        (m (div 3 5)) (count 5))
      (octahedron (rotate-y (rotate-x q (mul "t" (rad/s (div 1 3)))) (mul "t" (rad/s (div 1 2))))
                  (add (m (div 11 10)) (mul (m (div 1 12)) (sin (mul "t" (rad/s 1)))))))))

(defun material (p)
  (let ((strata (fract (mul (coord-y p) (freq (div 3 2))))))
    (blend (rgb (pct 28) (pct 22) (pct 19))
           (rgb (pct 88) (pct 62) (pct 34))
           strata)))

(defun sun-direction () (vec3 5 2 (sub 0 11)))
(defun sun-power () (div 7 5))
(defun sky () (rgb (pct 12) (pct 24) (pct 62)))
(defun terrain () (ridge "x"))
(defun relief () 35)
(defun tide () 18)

(defun ground-enabled () 0)
(defun metalness () 48)
(defun sky-haze () 0)
(defun impact-rings () 0)

; Dark brushed bronze & dispersive crystal optics against golden dawn god rays.
(defun roughness () 18)
(defun iridescence () 44)
(defun film-thickness () 310)
(defun emission () 6)
(defun transmission () 26)
(defun clearcoat () 82)
(defun sky-mood () 1)
(defun fog-density () 24)
(defun god-rays () 82)
(defun caustics () 76)
(defun exposure () 96)
(defun sim-mode () 0)
(defun audio-root () 43)
(defun audio-scale () 0)
(defun audio-density () 42)
(defun audio-timbre () 64)
