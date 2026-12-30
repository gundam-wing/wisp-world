; The gate and its orbiting heart
(defscene scene (p)
  (let ((q (translate p (vec3 0 (m 2) 0))))
    (union
      (torus (rotate-y q (rad (div 1 4)))
             (m 2) (m (div 2 5)))
      (sphere q (add (m (div 3 5))
                     (mul (m (div 1 8)) (sin (mul "t" (rad/s 1)))))))))

(defun material (p)
  (rgb 1 (pct 60) (pct 25)))

(defun sun-direction ()
  (vec3 4 2 (sub 0 9)))
(defun sun-power () 1)

(defun peaks (n) (* n 2))

(defun terrain ()
  (add (ridge "x")
       (wave "x" 6 (pct 8))))

(defun sky ()
  (blend (rgb 0 0 (pct 25))
         (rgb (pct 25) (pct 20) (pct 40))
         (pulse 6)))

(defun relief () (peaks 42))
(defun tide () 35)

; Storm fronts and seasonal selection
(defkernel weather
  (mul (noise (sub "x" (div "t" (sec 5))))
       (pulse 5)))

(defkernel erosion
  (mul (mul "water" "slope")
       (sub 1 (mul "plants" (pct 75)))))

(defkernel growth
  (mul (sub 1 "slope")
       (sub 1 (gpu-abs (sub "water" "trait")))))

(defkernel adaptation
  (mix "offspring" "water" (pct 25)))
