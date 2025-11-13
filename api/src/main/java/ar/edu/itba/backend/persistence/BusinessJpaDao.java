package ar.edu.itba.backend.persistence;

import ar.edu.itba.backend.model.Business;
import org.springframework.stereotype.Repository;

import javax.persistence.EntityManager;
import javax.persistence.PersistenceContext;
import javax.persistence.Query;
import javax.persistence.TypedQuery;
import java.util.List;
import java.util.Optional;

@Repository
public class BusinessJpaDao {

    @PersistenceContext
    private EntityManager em;

    public Optional<Business> findById(long id){
        return Optional.ofNullable(em.find(Business.class, id));
    }

    public void create(Business business){
        em.persist(business);
    }


    public void modify(Business business, String name, String email, String phone, String address){
        business.setName(name);
        business.setAddress(address);
        business.setEmail(email);
        business.setPhone(phone);
    }

    public List<Business> getAll(int offset, int limit){
        Query nativeQuery = em.createNativeQuery("""
            SELECT b.id FROM businesses
        """);

        TypedQuery<Business> query = em.createQuery("SELECT b FROM Business b ORDER BY b.id ASC", Business.class);

        return DaoUtils.paginatedQuery(em, nativeQuery, query, offset, limit);
    }

}
