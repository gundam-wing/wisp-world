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
