; HELIOSTAT  /  Brutalist KIFS Solar Observatory & Dispersive Crystal Core
; Monumental Knighty Menger stepped sanctuary with 8-fold polar colonnade
; and a levitating refracting crystal prism over a golden-dawn mirror flat.

(defscene scene (p)
  (let ((q (translate p (vec3 0 (div 5 2) 0))))
    (union
      (stairs-union
        (cut
          (chamfer-union
            (menger (rotate-y (translate p (vec3 0 (div 11 5) 0)) (mul "t" (div 1 14))) (div 1 12))
            (box (polar-repeat (translate p (vec3 0 (div 3 2) 0)) 8)
                 (vec3 (div 2 5) (div 12 5) (div 2 5)))
            (div 2 5))
          (sphere q (div 13 8)))
        (torus (rotate-x (rotate-y q (mul "t" (div 1 5))) (div 3 5)) (div 16 5) (div 1 5))
        (div 3 5) 5)
      (octahedron (rotate-y (rotate-x q (mul "t" (div 1 3))) (mul "t" (div 1 2)))
                  (add (div 11 10) (mul (div 1 12) (sin "t")))))))

(defun material (p)
  (let ((strata (fract (mul (coord-y p) (div 3 2)))))
    (blend (rgb (div 28 100) (div 22 100) (div 19 100))
           (rgb (div 88 100) (div 62 100) (div 34 100))
           strata)))

(defun sun-direction () (vec3 5 2 (sub 0 11)))
(defun sun-power () (div 7 5))
(defun sky () (rgb (div 12 100) (div 24 100) (div 62 100)))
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
