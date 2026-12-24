; Each node carries (result input ...), a GPU opcode and its operands.
(defmacro defprimitive (name params signature opcode)
  `(defun ,name ,params
     (list (quote ,signature) ,opcode (list ,@params))))

(defun shader-type (node)
  (if (list? node)
      (if (and (eq? (length node) 3)
               (list? (head node)) (head node)
               (string? (second node)) (list? (third node)))
          (head (head node))
          'invalid)
      (if (equal? node "p") 'vec3 (if (integer? node) 'scalar
          (if (or (equal? node "x") (equal? node "t")
                  (equal? node "water") (equal? node "slope")
                  (equal? node "plants") (equal? node "trait") (equal? node "offspring")
                  (equal? node "rain") (equal? node "wear")) 'scalar 'invalid)))))

(defun check-operands (args types)
  (if args
      (and types
           (check-node (head args) (head types))
           (check-operands (tail args) (tail types)))
      (eq? types nil)))

(defun check-node (node expected)
  (and (eq? (shader-type node) expected)
       (if (list? node)
           (check-operands (third node) (tail (head node)))
           t)))

; Applied bottom-up, before lowering.
(defun simplify (op args)
  (if (and (equal? op "mul") (eq? (second args) 1))
      (head args)
      (if (and (equal? op "add") (eq? (second args) 0))
          (head args)
          nil)))

(defun optimize-args (args)
  (if args
      (cons (optimize-shader (head args)) (optimize-args (tail args)))
      nil))

(defun optimize-shader (node)
  (if (list? node)
      (let ((args (optimize-args (third node))))
        (or (simplify (second node) args)
            (list (head node) (second node) args)))
      node))

; Append instructions to a continuation, preserving operand order.
(defun emit-args (args after)
  (if args
      (emit-node (head args) (emit-args (tail args) after))
      after))

(defun emit-node (node after)
  (if (list? node)
      (emit-args (third node) (cons (second node) after))
      (cons node after)))

(defun compile-shader (node expected)
  (if (check-node node expected)
      (apply #'vector (emit-node (optimize-shader node) nil))
      "type-error"))

(defun compile-world ()
  (vector (compile-shader (terrain) 'scalar)
          (compile-shader (sky) 'color)
          (relief) (tide)))

(defmacro defkernel (name expression)
  `(defun ,name () ,expression))

(defun compile-kernel ()
  (vector (compile-shader (weather) 'scalar)
          (compile-shader (erosion) 'scalar)
          (compile-shader (growth) 'scalar)
          (compile-shader (adaptation) 'scalar)))

(defmacro defscene (name params expression)
  `(defun ,name ,params ,expression))

(defun compile-scene ()
  (vector (compile-shader (scene "p") 'sdf)
          (compile-shader (material "p") 'color)
          (compile-shader (sun-direction) 'vec3)
          (compile-shader (sun-power) 'scalar)))

(defun compile-environment ()
  (vector (ground-enabled) (metalness) (sky-haze) (impact-rings)))
