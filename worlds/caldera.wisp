; The gate and its orbiting heart
(defscene scene (p)
  (let ((q (translate p (vec3 0 2 0))))
    (union
      (torus (rotate-y q (div 1 4))
             2 (div 2 5))
      (sphere q (add (div 3 5)
                     (mul (div 1 8) (sin "t")))))))

(defun material (p)
  (rgb 1 (div 3 5) (div 1 4)))

(defun sun-direction ()
  (vec3 4 2 (sub 0 9)))
(defun sun-power () 1)

(defun peaks (n) (* n 2))

(defun terrain ()
  (add (ridge "x")
       (wave "x" 6 (div 8 100))))

(defun sky ()
  (blend (rgb 0 0 (div 1 4))
         (rgb (div 1 4) (div 1 5) (div 2 5))
         (pulse 6)))

(defun relief () (peaks 42))
(defun tide () 35)

; Storm fronts and seasonal selection
(defkernel weather
  (mul (noise (sub "x" (mul "t" (div 1 5))))
       (pulse 5)))

(defkernel erosion
  (mul (mul "water" "slope")
       (sub 1 (mul "plants" (div 3 4)))))

(defkernel growth
  (mul (sub 1 "slope")
       (sub 1 (gpu-abs (sub "water" "trait")))))

(defkernel adaptation
  (mix "offspring" "water" (div 1 4)))
