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
